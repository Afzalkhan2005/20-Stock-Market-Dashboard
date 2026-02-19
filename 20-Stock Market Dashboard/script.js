// Login functionality
const users = [
    { username: 'trader', password: 'trade123', name: 'Trader User' },
    { username: 'admin', password: 'admin123', name: 'Admin User' }
];

const handleLogin = (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value;
    const password = document.getElementById('loginPassword').value;
    
    const user = users.find(u => u.username === username && u.password === password);
    
    if (user) {
        localStorage.setItem('currentUser', JSON.stringify(user));
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('appContainer').style.display = 'block';
        showToast('Login successful!', 'success');
        initApp();
    } else {
        showToast('Invalid credentials', 'error');
    }
};

const handleLogout = () => {
    localStorage.removeItem('currentUser');
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('appContainer').style.display = 'none';
    document.getElementById('loginForm').reset();
    showToast('Logged out successfully', 'success');
};

const checkAuth = () => {
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (user) {
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('appContainer').style.display = 'block';
        return true;
    }
    return false;
};

// Theme management
const initTheme = () => {
    const saved = localStorage.getItem('theme') || 'light';
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    document.querySelectorAll('.theme-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const theme = btn.dataset.theme;
            document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            if (theme === 'auto') {
                document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
                localStorage.setItem('theme', 'auto');
            } else {
                document.documentElement.setAttribute('data-theme', theme);
                localStorage.setItem('theme', theme);
            }
        });
    });
    
    if (saved === 'auto') {
        document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
        document.querySelector('[data-theme="auto"]')?.classList.add('active');
    } else {
        document.documentElement.setAttribute('data-theme', saved);
        document.querySelector(`[data-theme="${saved}"]`)?.classList.add('active');
    }
    
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (localStorage.getItem('theme') === 'auto') {
            document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
        }
    });
};

// Toast notifications
const showToast = (message, type = 'info') => {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    setTimeout(() => toast.classList.remove('show'), 3000);
};

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'k') {
        e.preventDefault();
        document.querySelector('[data-search-input]')?.focus();
    }
    if (e.key === 'r' && !e.ctrlKey) {
        e.preventDefault();
        document.querySelector('[data-refresh]')?.click();
    }
    if (e.key === 'Escape') {
        document.querySelector('[data-modal].show')?.classList.remove('show');
        document.getElementById('shortcutsHelp')?.classList.remove('show');
    }
    if (e.key === '?') {
        document.getElementById('shortcutsHelp')?.classList.toggle('show');
    }
});

// Ripple effect
document.addEventListener('click', (e) => {
    if (e.target.closest('.btn-primary')) {
        const btn = e.target.closest('.btn-primary');
        const ripple = btn.querySelector('.ripple');
        if (ripple) {
            const rect = btn.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            ripple.style.left = x + 'px';
            ripple.style.top = y + 'px';
            ripple.style.animation = 'none';
            setTimeout(() => ripple.style.animation = 'ripple-effect 0.6s ease-out', 10);
        }
    }
});

// Scroll to top
const scrollTopBtn = document.querySelector('[data-scroll-top]');
window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
        scrollTopBtn?.classList.add('show');
    } else {
        scrollTopBtn?.classList.remove('show');
    }
});

scrollTopBtn?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Stock data management
const stockData = {
    watchlist: JSON.parse(localStorage.getItem('watchlist')) || [],
    stocks: [
        { symbol: 'AAPL', name: 'Apple Inc.', price: 178.45, change: 2.34, changePercent: 1.33, volume: '52.3M', marketCap: '2.8T' },
        { symbol: 'MSFT', name: 'Microsoft Corp.', price: 378.91, change: -1.23, changePercent: -0.32, volume: '23.1M', marketCap: '2.8T' },
        { symbol: 'GOOGL', name: 'Alphabet Inc.', price: 141.80, change: 3.45, changePercent: 2.49, volume: '28.5M', marketCap: '1.8T' },
        { symbol: 'AMZN', name: 'Amazon.com Inc.', price: 178.35, change: 1.89, changePercent: 1.07, volume: '45.2M', marketCap: '1.8T' },
        { symbol: 'TSLA', name: 'Tesla Inc.', price: 242.84, change: -5.67, changePercent: -2.28, volume: '98.7M', marketCap: '771B' },
        { symbol: 'META', name: 'Meta Platforms', price: 484.03, change: 8.92, changePercent: 1.88, volume: '15.3M', marketCap: '1.2T' },
        { symbol: 'NVDA', name: 'NVIDIA Corp.', price: 875.28, change: 15.43, changePercent: 1.79, volume: '42.1M', marketCap: '2.2T' },
        { symbol: 'JPM', name: 'JPMorgan Chase', price: 198.52, change: -0.87, changePercent: -0.44, volume: '8.9M', marketCap: '578B' }
    ]
};

const saveWatchlist = () => {
    localStorage.setItem('watchlist', JSON.stringify(stockData.watchlist));
};

const toggleWatchlist = (symbol) => {
    const index = stockData.watchlist.indexOf(symbol);
    if (index > -1) {
        stockData.watchlist.splice(index, 1);
    } else {
        stockData.watchlist.push(symbol);
    }
    saveWatchlist();
    renderTable();
};

const renderTable = () => {
    const tbody = document.querySelector('[data-table-body]');
    const activeTab = document.querySelector('.tab.active')?.dataset.tab || 'all';
    
    let stocks = activeTab === 'watchlist' 
        ? stockData.stocks.filter(s => stockData.watchlist.includes(s.symbol))
        : stockData.stocks;
    
    tbody.innerHTML = stocks.map(stock => `
        <tr onclick="showStockModal('${stock.symbol}')">
            <td><strong>${stock.symbol}</strong></td>
            <td>${stock.name}</td>
            <td>$${stock.price.toFixed(2)}</td>
            <td class="${stock.change >= 0 ? 'up' : 'down'}">${stock.change >= 0 ? '+' : ''}${stock.change.toFixed(2)}</td>
            <td class="${stock.changePercent >= 0 ? 'up' : 'down'}">${stock.changePercent >= 0 ? '+' : ''}${stock.changePercent.toFixed(2)}%</td>
            <td>${stock.volume}</td>
            <td>${stock.marketCap}</td>
            <td>
                <button onclick="event.stopPropagation(); toggleWatchlist('${stock.symbol}')" style="background: none; border: none; cursor: pointer; font-size: 1.25rem;">
                    ${stockData.watchlist.includes(stock.symbol) ? '⭐' : '☆'}
                </button>
            </td>
        </tr>
    `).join('');
};

const showStockModal = (symbol) => {
    const stock = stockData.stocks.find(s => s.symbol === symbol);
    if (!stock) return;
    
    const modal = document.querySelector('[data-modal]');
    document.querySelector('[data-modal-title]').textContent = `${stock.symbol} - ${stock.name}`;
    document.querySelector('[data-modal-price]').textContent = `$${stock.price.toFixed(2)}`;
    
    modal.classList.add('show');
};

// Tab switching
document.querySelectorAll('[data-tab]').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('[data-tab]').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderTable();
    });
});

// Modal close
document.querySelector('[data-modal-close]')?.addEventListener('click', () => {
    document.querySelector('[data-modal]')?.classList.remove('show');
});

// Refresh button
document.querySelector('[data-refresh]')?.addEventListener('click', () => {
    showToast('Data refreshed', 'success');
    renderTable();
});

// Update time
const updateTime = () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    document.querySelector('[data-updated]').textContent = `Updated ${timeStr}`;
};

// Initialize app
const initApp = () => {
    renderTable();
    updateTime();
    setInterval(updateTime, 60000);
    
    // Check market status
    const now = new Date();
    const hour = now.getHours();
    const isWeekday = now.getDay() >= 1 && now.getDay() <= 5;
    const isMarketHours = hour >= 9 && hour < 16;
    const marketStatus = document.querySelector('[data-market-status]');
    
    if (isWeekday && isMarketHours) {
        marketStatus.textContent = 'Market Open';
        marketStatus.classList.add('open');
    } else {
        marketStatus.textContent = 'Market Closed';
        marketStatus.classList.remove('open');
    }
    
    // Ticker animation
    const tickerTrack = document.querySelector('[data-ticker-track]');
    const tickerItems = stockData.stocks.map(s => `
        <div class="ticker-item ${s.change >= 0 ? 'up' : 'down'}">
            <strong>${s.symbol}</strong>
            <span>$${s.price.toFixed(2)}</span>
            <span>${s.changePercent >= 0 ? '+' : ''}${s.changePercent.toFixed(2)}%</span>
        </div>
    `).join('');
    tickerTrack.innerHTML = tickerItems + tickerItems;
};

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }
    
    initTheme();
    
    if (checkAuth()) {
        initApp();
    }
});
