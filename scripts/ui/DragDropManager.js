import { Settings } from '../core/Settings.js';

export class DragDropManager {
    static draggedElement = null;
    static draggedType = null;
    static draggedParent = null;

    static initDragAndDrop() {
        const draggables = document.querySelectorAll('.draggable-card, .draggable-hex, .draggable-global-card');
        draggables.forEach(draggable => {
            if (draggable.dataset.dragInitialized === 'true') return;
            draggable.dataset.dragInitialized = 'true';

            draggable.addEventListener('dragstart', (e) => {
                if (e.target !== draggable) return;
                if(e.dataTransfer) {
                    e.dataTransfer.setData('text/plain', ''); 
                }
                DragDropManager.draggedElement = draggable;
                DragDropManager.draggedType = draggable.dataset.type;
                DragDropManager.draggedParent = draggable.dataset.parentHex || null;
                setTimeout(() => { draggable.classList.add('dragging'); }, 0);
            });

            draggable.addEventListener('dragend', (e) => {
                if (e.target !== draggable) return;
                draggable.classList.remove('dragging');
                document.querySelectorAll('.draggable-card, .draggable-hex, .draggable-global-card').forEach(el => el.classList.remove('drag-over'));
                
                let typeStr = DragDropManager.draggedType;
                DragDropManager.draggedElement = null;
                
                this.saveDragAndDropState();
            });

            draggable.addEventListener('dragover', (e) => {
                e.preventDefault();
                if (!DragDropManager.draggedElement || DragDropManager.draggedElement === draggable) return;
                if (DragDropManager.draggedType !== draggable.dataset.type) return;
                if (DragDropManager.draggedType === 'card' && DragDropManager.draggedParent !== draggable.dataset.parentHex) return;

                document.querySelectorAll('.draggable-card, .draggable-hex, .draggable-global-card').forEach(el => {
                    el.classList.remove('drag-over');
                    let header = el.querySelector('.goals-hex-header');
                    if (header) header.classList.remove('drag-over');
                });

                if (draggedType === 'hex') {
                    let header = draggable.querySelector('.goals-hex-header');
                    if (header) header.classList.add('drag-over');
                } else {
                    draggable.classList.add('drag-over');
                }
            });

            draggable.addEventListener('drop', (e) => {
                e.preventDefault();
                document.querySelectorAll('.draggable-card, .draggable-hex, .draggable-global-card').forEach(el => {
                    el.classList.remove('drag-over');
                    let header = el.querySelector('.goals-hex-header');
                    if (header) header.classList.remove('drag-over');
                });

                if (!DragDropManager.draggedElement || DragDropManager.draggedElement === draggable) return;
                if (DragDropManager.draggedType !== draggable.dataset.type) return;
                if (DragDropManager.draggedType === 'card' && DragDropManager.draggedParent !== draggable.dataset.parentHex) return;

                // Swap draggedElement and draggable
                const temp = document.createElement('div');
                draggable.parentNode.insertBefore(temp, draggable);
                DragDropManager.draggedElement.parentNode.insertBefore(draggable, DragDropManager.draggedElement);
                temp.parentNode.insertBefore(DragDropManager.draggedElement, temp);
                temp.remove();
            });
        });
    }

    static saveDragAndDropState() {
        let logiPreferences = Settings.logiPreferences;
        
        if (logiPreferences.group_hex) {
            // Save Hex Order
            const hexGroups = document.querySelectorAll('.draggable-hex');
            logiPreferences.hexOrder = Array.from(hexGroups).map(el => el.dataset.hex);
            
            // Save Card Order per Hex
            if(!logiPreferences.cardOrder) logiPreferences.cardOrder = {};
            hexGroups.forEach(hexEl => {
                let hexId = hexEl.dataset.hex;
                const cards = hexEl.querySelectorAll('.draggable-card');
                logiPreferences.cardOrder[hexId] = Array.from(cards).map(el => el.dataset.id);
            });
        } else {
            // Save Card Order for 'all'
            const cards = document.querySelectorAll('.draggable-card');
            if(!logiPreferences.cardOrder) logiPreferences.cardOrder = {};
            logiPreferences.cardOrder['all'] = Array.from(cards).map(el => el.dataset.id);
        }
        
        // Save Global Order
        const globalCards = document.querySelectorAll('.draggable-global-card');
        if (globalCards.length > 0) {
            let order = Array.from(globalCards).map(el => el.dataset.name);
            localStorage.setItem('globalOrder', JSON.stringify(order));
        }

        // Save to local storage
        Settings.toggleSetting('cardOrder', logiPreferences.cardOrder);
        Settings.toggleSetting('hexOrder', logiPreferences.hexOrder);
    }
}

window.DragDropManager = DragDropManager;
