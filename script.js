class RestaurantSalesSystem {
    constructor() {
        this.menuItems = [];
        this.currentDate = new Date().toISOString().split('T')[0];
        this.deleteConfirmation = null;
        this.init();
    }

    async init() {
        await this.loadMenuItems();
        this.setupEventListeners();
        this.updateCurrentTime();
        this.setDefaultOrderDate();
        this.loadSalesSummary();
        this.loadSalesHistory();
        
        // Update time every second
        setInterval(() => this.updateCurrentTime(), 1000);
    }

    setDefaultOrderDate() {
        document.getElementById('orderDate').value = this.currentDate;
        // Load summary and history for the default date
        this.loadSalesSummary();
        this.loadSalesHistory();
    }

    async loadMenuItems() {
        try {
            const response = await fetch('/api/menu');
            this.menuItems = await response.json();
            this.populateMenuDropdown();
        } catch (error) {
            console.error('Error loading menu items:', error);
        }
    }

    populateMenuDropdown() {
        const select = document.getElementById('menuItem');
        select.innerHTML = '<option value="">Pilih Menu</option>';
        
        this.menuItems.forEach(item => {
            const option = document.createElement('option');
            option.value = item.id;
            // Show only the name, not the price
            const displayName = item.name === 'Nasi campur' ? 
                `${item.name} (Harga Manual)` : 
                item.name;
            option.textContent = displayName;
            option.dataset.item = JSON.stringify(item);
            select.appendChild(option);
        });
    }

    setupEventListeners() {
        document.getElementById('menuItem').addEventListener('change', (e) => {
            this.updateOptions(e.target.value);
            // Special handling for Nasi campur - show price input
            const selectedItem = this.menuItems.find(item => item.id == e.target.value);
            if (selectedItem && selectedItem.name === 'Nasi campur') {
                this.showNasiCampurPriceInput();
            } else {
                this.hideNasiCampurPriceInput();
            }
        });

        document.getElementById('saleForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.logSale();
        });

        // Add event listener for date change
        document.getElementById('orderDate').addEventListener('change', (e) => {
            this.loadSalesSummary();
            this.loadSalesHistory();
        });
    }

    showNasiCampurPriceInput() {
        const priceInput = document.createElement('div');
        priceInput.className = 'form-group';
        priceInput.id = 'nasiCampurPriceGroup';
        priceInput.innerHTML = `
            <label for="nasiCampurPrice">Harga Nasi campur (Rp)</label>
            <input type="number" id="nasiCampurPrice" min="1000" step="500" placeholder="Masukkan harga" required>
        `;
        // Insert before additional charge fields
        const additionalChargeGroup = document.getElementById('additionalCharge').closest('.form-group');
        document.getElementById('saleForm').insertBefore(priceInput, additionalChargeGroup);
    }

    hideNasiCampurPriceInput() {
        const priceGroup = document.getElementById('nasiCampurPriceGroup');
        if (priceGroup) {
            priceGroup.remove();
        }
    }

    updateOptions(itemId) {
        const container = document.getElementById('optionsContainer');
        container.innerHTML = '';

        if (!itemId) return;

        const selectedItem = this.menuItems.find(item => item.id == itemId);
        if (selectedItem && selectedItem.options && selectedItem.options.length > 0) {
            selectedItem.options.forEach(option => {
                const optionDiv = document.createElement('div');
                optionDiv.className = 'option-item';
                optionDiv.innerHTML = `
                    <input type="checkbox" id="option_${option.id}" value="${option.id}" data-price="${option.price}">
                    <div class="option-item-content">
                        <div class="option-item-name">${option.name}</div>
                        <div class="option-item-price">+Rp${parseInt(option.price).toLocaleString()}</div>
                    </div>
                `;
                container.appendChild(optionDiv);
            });
        }
    }

    updateCurrentTime() {
        const now = new Date();
        const timeString = now.toLocaleString('id-ID', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        document.getElementById('currentTime').textContent = timeString;
    }

    async logSale() {
        const orderDate = document.getElementById('orderDate').value;
        const menuItemSelect = document.getElementById('menuItem');
        const quantity = parseInt(document.getElementById('quantity').value);
        const notes = document.getElementById('notes').value;
        const additionalCharge = parseFloat(document.getElementById('additionalCharge').value) || 0;
        const additionalChargeNotes = document.getElementById('additionalChargeNotes').value;

        if (!menuItemSelect.value) {
            this.showNotification('Silakan pilih menu', 'error');
            return;
        }

        const selectedItem = this.menuItems.find(item => item.id == menuItemSelect.value);
        
        // Special handling for Nasi campur
        let basePrice = parseFloat(selectedItem.price);
        if (selectedItem.name === 'Nasi campur') {
            const priceInput = document.getElementById('nasiCampurPrice');
            if (!priceInput || !priceInput.value) {
                this.showNotification('Silakan masukkan harga untuk Nasi campur', 'error');
                return;
            }
            basePrice = parseFloat(priceInput.value);
        }

        const selectedOptions = [];
        let totalOptionsPrice = 0;

        // Get selected options
        const optionCheckboxes = document.querySelectorAll('#optionsContainer input[type="checkbox"]:checked');
        optionCheckboxes.forEach(checkbox => {
            const optionId = checkbox.value;
            const option = selectedItem.options.find(opt => opt.id == optionId);
            if (option) {
                selectedOptions.push(option);
                totalOptionsPrice += parseFloat(option.price);
            }
        });

        const totalItemPrice = (basePrice + totalOptionsPrice + additionalCharge) * quantity;

        // Prepare options data including additional charge info
        const optionsData = [...selectedOptions];
        if (additionalCharge > 0 && additionalChargeNotes) {
            optionsData.push({
                name: additionalChargeNotes,
                price: additionalCharge
            });
        }

        const saleData = {
            menu_item_id: selectedItem.id,
            menu_item_name: selectedItem.name,
            quantity: quantity,
            base_price: basePrice,
            options: optionsData,
            options_price: totalOptionsPrice + additionalCharge,
            total_price: totalItemPrice,
            notes: notes,
            additional_charge: additionalCharge,
            additional_charge_notes: additionalChargeNotes,
            order_date: orderDate // Pass the selected date
        };

        try {
            const response = await fetch('/api/sales', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(saleData)
            });

            if (response.ok) {
                this.showNotification('Pesanan berhasil dicatat!');
                this.resetForm();
                this.loadSalesSummary();
                this.loadSalesHistory();
            } else {
                throw new Error('Gagal mencatat pesanan');
            }
        } catch (error) {
            console.error('Error logging sale:', error);
            this.showNotification('Error mencatat pesanan', 'error');
        }
    }

    async deleteSale(saleId, saleElement) {
        try {
            const response = await fetch(`/api/sales/${saleId}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                // Remove the element from DOM
                saleElement.style.opacity = '0';
                setTimeout(() => {
                    saleElement.remove();
                    this.showNotification('Pesanan berhasil dihapus!');
                    this.loadSalesSummary();
                }, 300);
            } else {
                throw new Error('Gagal menghapus pesanan');
            }
        } catch (error) {
            console.error('Error deleting sale:', error);
            this.showNotification('Error menghapus pesanan', 'error');
        }
    }

    showDeleteConfirmation(saleId, saleElement) {
        // Create confirmation dialog
        const dialog = document.createElement('div');
        dialog.className = 'confirm-dialog';
        dialog.innerHTML = `
            <div class="confirm-content">
                <h3>Hapus Pesanan</h3>
                <p>Yakin ingin menghapus pesanan ini? Tindakan ini tidak bisa dibatalkan.</p>
                <div class="confirm-buttons">
                    <button class="btn-cancel">Batal</button>
                    <button class="btn-confirm-delete">Hapus</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(dialog);

        // Add event listeners
        dialog.querySelector('.btn-cancel').addEventListener('click', () => {
            dialog.remove();
        });

        dialog.querySelector('.btn-confirm-delete').addEventListener('click', () => {
            dialog.remove();
            this.deleteSale(saleId, saleElement);
        });

        // Close on escape key
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                dialog.remove();
                document.removeEventListener('keydown', handleEscape);
            }
        };
        document.addEventListener('keydown', handleEscape);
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

    resetForm() {
        document.getElementById('saleForm').reset();
        document.getElementById('orderDate').value = this.currentDate; // Reset to today's date
        document.getElementById('optionsContainer').innerHTML = '';
        this.hideNasiCampurPriceInput();
    }

    async loadSalesSummary() {
        try {
            const selectedDate = document.getElementById('orderDate').value;
            const response = await fetch(`/api/sales/summary?date=${selectedDate}`);
            const summary = await response.json();
            
            document.getElementById('totalSales').textContent = summary.totalQuantity || 0;
            document.getElementById('totalRevenue').textContent = `Rp${parseInt(summary.totalRevenue || 0).toLocaleString()}`;
            document.getElementById('totalTransactions').textContent = summary.totalTransactions || 0;
        } catch (error) {
            console.error('Error loading sales summary:', error);
        }
    }

    async loadSalesHistory() {
        try {
            const selectedDate = document.getElementById('orderDate').value;
            const response = await fetch(`/api/sales/history?date=${selectedDate}`);
            const sales = await response.json();
            this.displaySalesHistory(sales);
        } catch (error) {
            console.error('Error loading sales history:', error);
        }
    }

    displaySalesHistory(sales) {
        const container = document.getElementById('salesHistory');
        container.innerHTML = '';

        if (sales.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>Belum ada penjualan hari ini</p></div>';
            return;
        }

        sales.forEach(sale => {
            const saleDiv = document.createElement('div');
            saleDiv.className = 'sale-item';
            saleDiv.dataset.saleId = sale.id;
            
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
                    // Handle case where options is already an array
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
                <div class="sale-item-actions">
                    <button class="btn-delete" data-sale-id="${sale.id}">Hapus</button>
                </div>
            `;
            
            // Add delete button event listener
            const deleteBtn = saleDiv.querySelector('.btn-delete');
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showDeleteConfirmation(sale.id, saleDiv);
            });
            
            container.appendChild(saleDiv);
        });
    }
}

// Initialize the system when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new RestaurantSalesSystem();
});

// Prevent zoom on input focus for mobile
document.addEventListener('DOMContentLoaded', function() {
    const viewport = document.querySelector('meta[name="viewport"]');
    if (viewport) {
        viewport.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
    }
});

// Handle mobile keyboard better
document.addEventListener('focusin', function(e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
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
`;
document.head.appendChild(style);