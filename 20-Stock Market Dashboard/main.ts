interface StockQuote {
  symbol: string;
  companyName: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: number;
  high: number;
  low: number;
  open: number;
  prevClose: number;
}

interface CandleData {
  t: number[];
  c: number[];
}

const API_KEY = "YOUR_FINNHUB_API_KEY";
const REFRESH_INTERVAL = 20000;
const STORAGE_KEYS = {
  theme: "nova_stock_theme",
  watchlist: "nova_stock_watchlist"
};

const DEFAULT_SYMBOLS = ["AAPL", "MSFT", "TSLA", "NVDA", "AMZN", "GOOGL", "META", "NFLX"];
const INDEX_SYMBOLS = ["SPY", "QQQ", "DIA", "NIFTYBEES.NS"];

class StockAPI {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async request(url: string): Promise<any> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error("API request failed");
    }
    return response.json();
  }

  async fetchQuote(symbol: string): Promise<StockQuote> {
    const quoteUrl = `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${this.apiKey}`;
    const profileUrl = `https://finnhub.io/api/v1/stock/profile2?symbol=${symbol}&token=${this.apiKey}`;
    const [quote, profile] = await Promise.all([this.request(quoteUrl), this.request(profileUrl)]);
    return {
      symbol,
      companyName: profile.name || symbol,
      price: quote.c || 0,
      change: quote.d || 0,
      changePercent: quote.dp || 0,
      volume: quote.v || 0,
      marketCap: profile.marketCapitalization || 0,
      high: quote.h || 0,
      low: quote.l || 0,
      open: quote.o || 0,
      prevClose: quote.pc || 0
    };
  }

  async fetchBatch(symbols: string[]): Promise<StockQuote[]> {
    const results = await Promise.all(symbols.map((symbol) => this.fetchQuote(symbol)));
    return results;
  }

  async fetchCandles(symbol: string, resolution: string, from: number, to: number): Promise<CandleData> {
    const url = `https://finnhub.io/api/v1/stock/candle?symbol=${symbol}&resolution=${resolution}&from=${from}&to=${to}&token=${this.apiKey}`;
    const data = await this.request(url);
    return { t: data.t || [], c: data.c || [] };
  }
}

class WatchlistManager {
  private items: Set<string>;

  constructor() {
    this.items = new Set(this.load());
  }

  private load(): string[] {
    const stored = localStorage.getItem(STORAGE_KEYS.watchlist);
    if (!stored) return [];
    try {
      return JSON.parse(stored) as string[];
    } catch (error) {
      return [];
    }
  }

  private save(): void {
    localStorage.setItem(STORAGE_KEYS.watchlist, JSON.stringify(Array.from(this.items)));
  }

  toggle(symbol: string): void {
    if (this.items.has(symbol)) {
      this.items.delete(symbol);
    } else {
      this.items.add(symbol);
    }
    this.save();
  }

  has(symbol: string): boolean {
    return this.items.has(symbol);
  }

  list(): string[] {
    return Array.from(this.items);
  }
}

class ThemeManager {
  private toggle: HTMLButtonElement | null;

  constructor(toggle: HTMLButtonElement | null) {
    this.toggle = toggle;
  }

  init(): void {
    const stored = localStorage.getItem(STORAGE_KEYS.theme) || "light";
    this.apply(stored);
    this.toggle?.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      this.apply(next);
      localStorage.setItem(STORAGE_KEYS.theme, next);
    });
  }

  private apply(mode: string): void {
    document.documentElement.dataset.theme = mode;
    if (this.toggle) {
      this.toggle.textContent = mode === "dark" ? "Dark" : "Light";
    }
  }
}

class ChartManager {
  private chart: any;

  render(canvas: HTMLCanvasElement, labels: string[], data: number[], accent: string): void {
    if (this.chart) {
      this.chart.destroy();
    }
    this.chart = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            data,
            borderColor: accent,
            backgroundColor: "rgba(230, 107, 60, 0.2)",
            fill: true,
            tension: 0.4
          }
        ]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { x: { display: false }, y: { display: false } }
      }
    });
  }
}

class DashboardManager {
  private api: StockAPI;
  private watchlist: WatchlistManager;
  private chart: ChartManager;
  private stocks: StockQuote[] = [];
  private sortKey: keyof StockQuote = "marketCap";
  private sortDirection: "asc" | "desc" = "desc";
  private query = "";
  private tab: "all" | "watchlist" = "all";
  private previousPrices = new Map<string, number>();
  private history = new Map<string, number[]>();

  private tableBody = document.querySelector("[data-table-body]") as HTMLTableSectionElement | null;
  private loading = document.querySelector("[data-loading]") as HTMLDivElement | null;
  private updated = document.querySelector("[data-updated]") as HTMLSpanElement | null;
  private status = document.querySelector("[data-market-status]") as HTMLSpanElement | null;
  private tickerTrack = document.querySelector("[data-ticker-track]") as HTMLDivElement | null;

  private modal = document.querySelector("[data-modal]") as HTMLDivElement | null;
  private modalTitle = document.querySelector("[data-modal-title]") as HTMLHeadingElement | null;
  private modalPrice = document.querySelector("[data-modal-price]") as HTMLParagraphElement | null;
  private modalMetrics = document.querySelector("[data-modal-metrics]") as HTMLDivElement | null;
  private modalWatch = document.querySelector("[data-modal-watch]") as HTMLButtonElement | null;
  private chartCanvas = document.getElementById("stockChart") as HTMLCanvasElement | null;

  private searchInput = document.querySelector("[data-search-input]") as HTMLInputElement | null;
  private suggestions = document.querySelector("[data-suggestions]") as HTMLDivElement | null;

  constructor(api: StockAPI, watchlist: WatchlistManager, chart: ChartManager) {
    this.api = api;
    this.watchlist = watchlist;
    this.chart = chart;
  }

  init(): void {
    this.bindHeader();
    this.bindTable();
    this.bindModal();
    this.bindSearch();
    this.updateMarketStatus();
    this.fetchAndRender();
    setInterval(() => this.fetchAndRender(), REFRESH_INTERVAL);
    this.initReveal();
    this.initScrollTop();
  }

  private bindHeader(): void {
    document.querySelector("[data-refresh]")?.addEventListener("click", () => this.fetchAndRender());
    document.querySelectorAll("[data-sort]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.getAttribute("data-sort");
        if (!key) return;
        const map: Record<string, keyof StockQuote> = {
          price: "price",
          change: "changePercent",
          marketCap: "marketCap"
        };
        this.sortKey = map[key];
        this.sortDirection = this.sortDirection === "asc" ? "desc" : "asc";
        this.renderTable();
      });
    });

    document.querySelectorAll("[data-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        document.querySelectorAll("[data-tab]").forEach((btn) => btn.classList.remove("active"));
        button.classList.add("active");
        this.tab = (button.getAttribute("data-tab") as "all" | "watchlist") || "all";
        this.renderTable();
      });
    });
  }

  private bindTable(): void {
    this.tableBody?.addEventListener("click", (event) => {
      const watch = (event.target as HTMLElement).closest("[data-watch]") as HTMLButtonElement | null;
      if (watch) {
        const symbol = watch.getAttribute("data-watch") || "";
        this.watchlist.toggle(symbol);
        this.renderTable();
        return;
      }
      const row = (event.target as HTMLElement).closest("tr");
      const symbol = row?.getAttribute("data-symbol");
      if (symbol) {
        this.openModal(symbol);
      }
    });
  }

  private bindModal(): void {
    document.querySelector("[data-modal-close]")?.addEventListener("click", () => this.closeModal());
    this.modal?.addEventListener("click", (event) => {
      if (event.target === this.modal) {
        this.closeModal();
      }
    });

    document.querySelectorAll("[data-range]").forEach((button) => {
      button.addEventListener("click", () => {
        const range = button.getAttribute("data-range") || "1D";
        const symbol = this.modal?.getAttribute("data-symbol");
        if (symbol) {
          this.loadChart(symbol, range);
        }
      });
    });
  }

  private bindSearch(): void {
    const symbols = DEFAULT_SYMBOLS;
    this.searchInput?.addEventListener("input", (event) => {
      this.query = (event.target as HTMLInputElement).value.trim().toLowerCase();
      this.renderTable();
      if (!this.query) {
        this.suggestions?.classList.remove("open");
        return;
      }
      if (this.suggestions) {
        const matches = symbols.filter((symbol) => symbol.toLowerCase().includes(this.query));
        this.suggestions.innerHTML = matches
          .map((symbol) => `<button type="button" data-suggest="${symbol}">${symbol}</button>`)
          .join("");
        this.suggestions.classList.add("open");
      }
    });

    this.suggestions?.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("[data-suggest]") as HTMLButtonElement | null;
      if (!button) return;
      const symbol = button.getAttribute("data-suggest") || "";
      if (this.searchInput) this.searchInput.value = symbol;
      this.query = symbol.toLowerCase();
      this.suggestions?.classList.remove("open");
      this.renderTable();
    });
  }

  private updateMarketStatus(): void {
    if (!this.status) return;
    const now = new Date();
    const nyTime = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
    const day = nyTime.getDay();
    const hour = nyTime.getHours();
    const minute = nyTime.getMinutes();
    const isWeekday = day >= 1 && day <= 5;
    const isOpen = isWeekday && (hour > 9 || (hour === 9 && minute >= 30)) && hour < 16;
    this.status.textContent = isOpen ? "Market Open" : "Market Closed";
    this.status.classList.toggle("open", isOpen);
  }

  private showLoading(state: boolean): void {
    this.loading?.classList.toggle("active", state);
  }

  private updateTimestamp(): void {
    const now = new Date();
    if (this.updated) {
      this.updated.textContent = `Updated ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    }
  }

  private async fetchAndRender(): Promise<void> {
    if (API_KEY === "YOUR_FINNHUB_API_KEY") {
      if (this.tableBody) {
        this.tableBody.innerHTML = `<tr><td colspan="8">Add your Finnhub API key in main.ts.</td></tr>`;
      }
      return;
    }
    this.showLoading(true);
    try {
      const symbols = Array.from(new Set([...DEFAULT_SYMBOLS, ...this.watchlist.list()]));
      this.stocks = await this.api.fetchBatch(symbols);
      await this.loadIndexCards();
      this.renderTable();
      this.updateTicker();
      this.updateTimestamp();
    } catch (error) {
      if (this.tableBody) {
        this.tableBody.innerHTML = `<tr><td colspan="8">Failed to load stock data.</td></tr>`;
      }
    } finally {
      this.showLoading(false);
    }
  }

  private async loadIndexCards(): Promise<void> {
    const cards = document.querySelectorAll("[data-index]");
    const results = await this.api.fetchBatch(INDEX_SYMBOLS);
    cards.forEach((card) => {
      const symbol = card.getAttribute("data-index");
      const stock = results.find((item) => item.symbol === symbol);
      if (!stock) return;
      const price = card.querySelector("[data-index-price]");
      const change = card.querySelector("[data-index-change]");
      if (price) price.textContent = formatCurrency(stock.price);
      if (change) {
        change.textContent = `${stock.changePercent >= 0 ? "+" : ""}${stock.changePercent.toFixed(2)}%`;
        change.className = stock.changePercent >= 0 ? "positive" : "negative";
      }
      const canvas = card.querySelector("[data-index-sparkline]") as HTMLCanvasElement | null;
      if (canvas) {
        const history = this.pushHistory(stock.symbol, stock.price);
        this.renderSparkline(canvas, history);
      }
    });
  }

  private renderTable(): void {
    if (!this.tableBody) return;
    let rows = [...this.stocks];
    if (this.tab === "watchlist") {
      rows = rows.filter((stock) => this.watchlist.has(stock.symbol));
    }
    if (this.query) {
      rows = rows.filter(
        (stock) =>
          stock.symbol.toLowerCase().includes(this.query) ||
          stock.companyName.toLowerCase().includes(this.query)
      );
    }
    rows.sort((a, b) => {
      const valueA = a[this.sortKey] ?? 0;
      const valueB = b[this.sortKey] ?? 0;
      return this.sortDirection === "asc" ? valueA - valueB : valueB - valueA;
    });

    this.tableBody.innerHTML = "";
    rows.forEach((stock) => {
      const prev = this.previousPrices.get(stock.symbol);
      const row = document.createElement("tr");
      row.dataset.symbol = stock.symbol;
      const changeClass = stock.changePercent >= 0 ? "positive" : "negative";
      if (prev && prev !== stock.price) {
        row.classList.add("row-flash", stock.price > prev ? "positive" : "negative");
      }
      this.previousPrices.set(stock.symbol, stock.price);
      this.pushHistory(stock.symbol, stock.price);

      row.innerHTML = `
        <td>${stock.symbol}</td>
        <td>${stock.companyName}</td>
        <td>${formatCurrency(stock.price)}</td>
        <td class="change ${changeClass}">${stock.change >= 0 ? "+" : ""}${stock.change.toFixed(2)}</td>
        <td class="change ${changeClass}">
          ${stock.changePercent >= 0 ? "+" : ""}${stock.changePercent.toFixed(2)}%
        </td>
        <td>${formatNumber(stock.volume)}</td>
        <td>${formatNumber(stock.marketCap)}</td>
        <td>
          <button class="watch-button ${this.watchlist.has(stock.symbol) ? "active" : ""}" type="button" data-watch="${
        stock.symbol
      }">
            ${this.watchlist.has(stock.symbol) ? "Watching" : "Watch"}
          </button>
        </td>
      `;
      this.tableBody?.appendChild(row);
    });
  }

  private updateTicker(): void {
    if (!this.tickerTrack) return;
    const items = this.stocks.slice(0, 6).map((stock) => {
      const cls = stock.changePercent >= 0 ? "positive" : "negative";
      return `
        <div class="ticker-item ${cls}">
          <strong>${stock.symbol}</strong>
          <span>${formatCurrency(stock.price)}</span>
          <span>${stock.changePercent >= 0 ? "+" : ""}${stock.changePercent.toFixed(2)}%</span>
        </div>
      `;
    });
    this.tickerTrack.innerHTML = items.concat(items).join("");
  }

  private pushHistory(symbol: string, price: number): number[] {
    const history = this.history.get(symbol) || [];
    history.push(price);
    if (history.length > 24) {
      history.shift();
    }
    this.history.set(symbol, history);
    return history;
  }

  private renderSparkline(canvas: HTMLCanvasElement, series: number[]): void {
    const ctx = canvas.getContext("2d");
    if (!ctx || series.length < 2) return;
    const width = canvas.width || canvas.offsetWidth;
    const height = canvas.height || canvas.offsetHeight;
    const max = Math.max(...series);
    const min = Math.min(...series);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#e66b3c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    series.forEach((value, index) => {
      const x = (index / (series.length - 1)) * width;
      const y = height - ((value - min) / (max - min || 1)) * height;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  private async openModal(symbol: string): Promise<void> {
    const stock = this.stocks.find((item) => item.symbol === symbol);
    if (!stock || !this.modal) return;
    this.modal.setAttribute("data-symbol", symbol);
    if (this.modalTitle) this.modalTitle.textContent = `${stock.companyName} (${symbol})`;
    if (this.modalPrice) this.modalPrice.textContent = formatCurrency(stock.price);
    if (this.modalMetrics) {
      this.modalMetrics.innerHTML = `
        <div>High: ${formatCurrency(stock.high)}</div>
        <div>Low: ${formatCurrency(stock.low)}</div>
        <div>Open: ${formatCurrency(stock.open)}</div>
        <div>Prev Close: ${formatCurrency(stock.prevClose)}</div>
        <div>Volume: ${formatNumber(stock.volume)}</div>
        <div>Market Cap: ${formatNumber(stock.marketCap)}</div>
      `;
    }
    if (this.modalWatch) {
      this.modalWatch.textContent = this.watchlist.has(symbol) ? "Watching" : "Watch";
      this.modalWatch.onclick = () => {
        this.watchlist.toggle(symbol);
        this.modalWatch!.textContent = this.watchlist.has(symbol) ? "Watching" : "Watch";
        this.renderTable();
      };
    }
    this.modal.classList.add("open");
    await this.loadChart(symbol, "1D");
  }

  private closeModal(): void {
    this.modal?.classList.remove("open");
  }

  private async loadChart(symbol: string, range: string): Promise<void> {
    if (!this.chartCanvas) return;
    const now = Math.floor(Date.now() / 1000);
    const ranges: Record<string, { from: number; resolution: string }> = {
      "1D": { from: now - 60 * 60 * 24, resolution: "15" },
      "1W": { from: now - 60 * 60 * 24 * 7, resolution: "60" },
      "1M": { from: now - 60 * 60 * 24 * 30, resolution: "D" },
      "1Y": { from: now - 60 * 60 * 24 * 365, resolution: "W" }
    };
    const config = ranges[range];
    try {
      const data = await this.api.fetchCandles(symbol, config.resolution, config.from, now);
      const labels = data.t.map((t) => new Date(t * 1000).toLocaleDateString());
      this.chart.render(this.chartCanvas, labels, data.c, "#e66b3c");
    } catch (error) {
      const history = this.history.get(symbol) || [];
      const labels = history.map((_, index) => `${index + 1}`);
      this.chart.render(this.chartCanvas, labels, history, "#e66b3c");
    }
  }

  private initReveal(): void {
    const elements = document.querySelectorAll("[data-reveal]");
    elements.forEach((el) => el.classList.add("reveal"));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
          }
        });
      },
      { threshold: 0.2 }
    );
    elements.forEach((el) => observer.observe(el));
  }

  private initScrollTop(): void {
    const button = document.querySelector("[data-scroll-top]");
    if (!button) return;
    window.addEventListener("scroll", () => {
      button.classList.toggle("show", window.scrollY > 400);
    });
    button.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }
}

const formatCurrency = (value: number): string => {
  if (!value) return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  }).format(value);
};

const formatNumber = (value: number): string => {
  if (!value) return "--";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(value);
};

new ThemeManager(document.querySelector("[data-theme-toggle]") as HTMLButtonElement | null).init();
new DashboardManager(new StockAPI(API_KEY), new WatchlistManager(), new ChartManager()).init();
