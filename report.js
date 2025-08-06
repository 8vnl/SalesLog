class SalesReportSystem {
    constructor() {
        this.currentDate = new Date().toISOString().split('T')[0];
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setDefaultDate();
        this.updateCurrentTime();
        
        // Update time every second
        setInterval(() => this.updateCurrentTime(), 1000);
    }

    setDefaultDate() {
        document.getElementById('reportDate').value = this.currentDate;
    }

    setupEventListeners() {
        document.getElementById('reportForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.loadReport();
        });
    }

    updateCurrentTime() {
        const now = new Date();
        const timeString = now.toLocaleString('id-ID', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        document.getElementById('currentTime').textContent = timeString;
    }

    async loadReport() {
        const selectedDate = document.getElementById('reportDate').value;
        
        try {
            // Load summary
            const summaryResponse = await fetch(`/api/sales/summary?date=${selectedDate}`);
            const summary = await summaryResponse.json();
            
            // Load detailed menu sales
            const menuDetailsResponse = await fetch(`/api/sales/menu-details?date=${selectedDate}`);
            const menuDetails = await menuDetailsResponse.json();
            
            // Load sales history
            const historyResponse = await fetch(`/api/sales/history?date=${selectedDate}`);
            const salesHistory = await historyResponse.json();
            
            this.displayReport(summary, menuDetails, salesHistory, selectedDate);
        } catch (error) {
            console.error('Error loading report:', error);
            this.showNotification('Error memuat laporan', 'error');
        }
    }

    displayReport(summary, menuDetails, salesHistory, date) {
        // Update summary cards
        document.getElementById('reportTotalItems').textContent = summary.totalQuantity || 0;
        document.getElementById('reportTotalRevenue').textContent = `Rp${parseInt(summary.totalRevenue || 0).toLocaleString()}`;
        document.getElementById('reportTotalOrders').textContent = summary.totalTransactions || 0;

        // Display menu details
        this.displayMenuDetails(menuDetails);

        // Display sales history
        this.displaySalesHistory(salesHistory);

        // Show report section
        document.getElementById('salesReportSection').style.display = 'block';
    }

    displayMenuDetails(menuDetails) {
        const container = document.getElementById('menuSalesDetails');
        container.innerHTML = '';

        if (menuDetails.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>Tidak ada penjualan</p></div>';
            return;
        }

        menuDetails.forEach(item => {
            const detailDiv = document.createElement('div');
            detailDiv.className = 'menu-detail-item';
            
            detailDiv.innerHTML = `
                <div class="menu-detail-header">
                    <div class="menu-detail-name">${item.menu_item_name}</div>
                    <div class="menu-detail-stats">
                        <span class="menu-detail-quantity">${item.total_quantity} item</span>
                        <span class="menu-detail-revenue">Rp${parseInt(item.total_revenue).toLocaleString()}</span>
                    </div>
                </div>
                <div class="menu-detail-bar">
                    <div class="menu-detail-progress" style="width: ${(item.total_revenue / Math.max(...menuDetails.map(d => d.total_revenue)) * 100)}%"></div>
                </div>
            `;
            
            container.appendChild(detailDiv);
        });
    }

    displaySalesHistory(sales) {
        const container = document.getElementById('reportSalesHistory');
        container.innerHTML = '';

        if (sales.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>Tidak ada penjualan</p></div>';
            return;
        }

        sales.forEach(sale => {
            const saleDiv = document.createElement('div');
            saleDiv.className = 'sale-item';
            
            const saleTime = new Date(sale.created_at).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });

            let optionsHtml = '';
            if (sale.options && sale.options.length > 0) {
                try {
                    const options = JSON.parse(sale.options);
                    if (options.length > 0) {
                        const optionsList = options.map(opt => opt.name).join(', ');
                        optionsHtml = `<div class="sale-item-options">+ ${optionsList}</div>`;
                    }
                } catch (e) {
                    if (Array.isArray(sale.options)) {
                        const optionsList = sale.options.map(opt => opt.name).join(', ');
                        optionsHtml = `<div class="sale-item-options">+ ${optionsList}</div>`;
                    }
                }
            }

            let notesHtml = '';
            if (sale.notes) {
                notesHtml = `<div class="sale-item-notes">"${sale.notes}"</div>`;
            }

            saleDiv.innerHTML = `
                <div class="sale-item-header">
                    <div class="sale-item-title">${sale.menu_item_name}</div>
                    <div class="sale-item-quantity">${sale.quantity}</div>
                </div>
                <div class="sale-item-meta">
                    <div class="sale-item-price">Rp${parseInt(sale.total_price).toLocaleString()}</div>
                    <div>${saleTime}</div>
                </div>
                ${optionsHtml}
                ${notesHtml}
            `;
            
            container.appendChild(saleDiv);
        });
    }

    showNotification(message, type = 'success') {
        // Remove existing notifications
        const existing = document.querySelector('.notification');
        if (existing) existing.remove();

        // Create notification
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: ${type === 'error' ? '#ef4444' : '#10b981'};
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            font-weight: 500;
            z-index: 1000;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            animation: slideDown 0.3s ease;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);

        // Remove after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.style.animation = 'fadeOut 0.3s ease';
                setTimeout(() => {
                    if (notification.parentNode) {
                        notification.remove();
                    }
                }, 300);
            }
        }, 3000);
    }
}

// Initialize the system when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new SalesReportSystem();
});

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideDown {
        from {
            opacity: 0;
            transform: translate(-50%, -20px);
        }
        to {
            opacity: 1;
            transform: translate(-50%, 0);
        }
    }
    
    @keyframes fadeOut {
        from {
            opacity: 1;
            transform: translate(-50%, 0);
        }
        to {
            opacity: 0;
            transform: translate(-50%, -20px);
        }
    }
    
    .notification {
        animation-duration: 0.3s;
        animation-fill-mode: both;
    }
    
    /* Menu Detail Styles */
    .menu-detail-item {
        background: var(--surface-light);
        border-radius: 12px;
        padding: 1rem;
        margin-bottom: 0.75rem;
        border: 1px solid var(--border);
    }
    
    .menu-detail-item:last-child {
        margin-bottom: 0;
    }
    
    .menu-detail-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.5rem;
    }
    
    .menu-detail-name {
        font-weight: 600;
        font-size: 1rem;
    }
    
    .menu-detail-stats {
        display: flex;
        gap: 1rem;
        font-size: 0.875rem;
    }
    
    .menu-detail-quantity {
        color: var(--text-secondary);
    }
    
    .menu-detail-revenue {
        color: var(--success);
        font-weight: 600;
    }
    
    .menu-detail-bar {
        width: 100%;
        height: 6px;
        background: var(--surface);
        border-radius: 3px;
        overflow: hidden;
    }
    
    .menu-detail-progress {
        height: 100%;
        background: linear-gradient(90deg, var(--primary), var(--secondary));
        border-radius: 3px;
        transition: width 0.3s ease;
    }
    
    .report-details {
        background: var(--surface);
        border-radius: 16px;
        padding: 1.5rem;
        box-shadow: 0 4px 6px var(--shadow);
        margin-bottom: 1.5rem;
    }
    
    .report-details h3 {
        font-size: 1.25rem;
        font-weight: 600;
        margin-bottom: 1rem;
        color: var(--text-primary);
    }
    
    .menu-details-list {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
`;
document.head.appendChild(style);