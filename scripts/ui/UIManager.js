import { State } from '../core/State.js';

export class UIManager {
    static escapeHtml(text) {
        if (!text) return "";
        return text.replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    }

    static initClocks() {
        const ceuEl = document.getElementById('clockCEU');
        const sydEl = document.getElementById('clockSYD');
        if (!ceuEl || !sydEl) return;

        const updateClocks = () => {
            const now = new Date();
            const ceuTime = now.toLocaleTimeString('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
            const sydTime = now.toLocaleTimeString('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit' });
            ceuEl.textContent = `CEU: ${ceuTime}`;
            sydEl.textContent = `SYD: ${sydTime}`;
        };

        updateClocks();
        setInterval(updateClocks, 1000);
    }

    static showToast(message, type = "success") {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        let icon = type === 'error' ? '❌' : type === 'warning' ? '⚠️' : type === 'info' ? 'ℹ️' : '✅';
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `<span style="font-size:18px;">${icon}</span> <span>${this.escapeHtml(message)}</span>`;
        container.appendChild(toast);
        
        setTimeout(() => { 
            toast.classList.add('removing');
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }

    static showModal(title, htmlContent) {
        const modal = document.getElementById('genericModal');
        const titleEl = document.getElementById('genericModalTitle');
        const bodyEl = document.getElementById('genericModalBody');
        
        if (modal && titleEl && bodyEl) {
            titleEl.innerText = title;
            bodyEl.innerHTML = htmlContent;
            modal.style.display = 'flex';
        } else {
            console.warn("genericModal elements not found in the DOM.");
        }
    }

    static customPrompt(message, defaultValue = '') {
        return new Promise((resolve) => {
            const modal = document.getElementById('promptModal');
            document.getElementById('promptMessage').innerText = message;
            const input = document.getElementById('promptInput');
            input.value = defaultValue;
            modal.style.display = 'flex'; 
            input.focus();
            
            const confirmBtn = document.getElementById('promptConfirm');
            const cancelBtn = document.getElementById('promptCancel');
            
            const cleanup = () => { 
                modal.style.display = 'none'; 
                confirmBtn.onclick = null; 
                cancelBtn.onclick = null; 
            };
            
            confirmBtn.onclick = () => { resolve(input.value); cleanup(); };
            cancelBtn.onclick = () => { resolve(null); cleanup(); };
        });
    }

    static customConfirm(message) {
        return new Promise((resolve) => {
            const modal = document.getElementById('promptModal');
            document.getElementById('promptMessage').innerText = message;
            document.getElementById('promptInput').style.display = 'none';
            modal.style.display = 'flex';
            
            const confirmBtn = document.getElementById('promptConfirm');
            const cancelBtn = document.getElementById('promptCancel');
            confirmBtn.innerText = "Yes, Delete"; 
            confirmBtn.style.background = "#ef4444";
            
            const cleanup = () => { 
                modal.style.display = 'none'; 
                document.getElementById('promptInput').style.display = 'block'; 
                confirmBtn.innerText = "Confirm"; 
                confirmBtn.style.background = "#10b981";
                confirmBtn.onclick = null; 
                cancelBtn.onclick = null; 
            };
            
            confirmBtn.onclick = () => { resolve(true); cleanup(); };
            cancelBtn.onclick = () => { resolve(false); cleanup(); };
        });
    }

    static toggleMenu(event, menuId) {
        event.stopPropagation(); 
        this.closeAllMenus();
        document.getElementById(menuId).classList.toggle("show-menu");
    }

    static closeAllMenus() {
        var dropdowns = document.getElementsByClassName("dropdown-content");
        for (var i = 0; i < dropdowns.length; i++) dropdowns[i].classList.remove('show-menu');
    }

    static populateTypeDropdown() {
        const typesNormal = [...new Set(State.globalStockpiles.filter(s => !s.is_facility).map(item => item.type))];
        const selectNormal = document.getElementById('searchType');
        if (selectNormal) {
            const currentValNormal = selectNormal.value; 
            selectNormal.innerHTML = '<option value="">All Types</option>';
            typesNormal.forEach(t => { 
                let escapedT = this.escapeHtml(t);
                let selected = (t === currentValNormal) ? "selected" : "";
                selectNormal.innerHTML += `<option value="${escapedT}" ${selected}>${escapedT}</option>`; 
            });
        }

        const typesFacility = [...new Set(State.globalStockpiles.filter(s => s.is_facility).map(item => item.type))];
        const selectFacility = document.getElementById('searchFacilityType');
        if (selectFacility) {
            const currentValFacility = selectFacility.value; 
            selectFacility.innerHTML = '<option value="">All Types</option>';
            typesFacility.forEach(t => { 
                let escapedT = this.escapeHtml(t);
                let selected = (t === currentValFacility) ? "selected" : "";
                selectFacility.innerHTML += `<option value="${escapedT}" ${selected}>${escapedT}</option>`; 
            });
        }
    }
}
