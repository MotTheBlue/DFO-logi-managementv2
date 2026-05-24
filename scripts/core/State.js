export class StateManager {
    constructor() {
        this.globalUser = null;
        this.globalUserRole = null;
        this.globalUserRestrictions = {};
        this.globalStockpiles = [];
        this.globalInventories = {};
        this.globalValidItems = {};
        this.globalTemplates = {};
        this.globalItemSettings = {};
        this.globalItemsConfig = {};
        this.globalSettings = {};
        this.currentModalId = null;
        this.currentModalType = null;
        this.currentModalName = null;
    }

    setModalInfo(id, name, type) {
        this.currentModalId = id;
        this.currentModalName = name;
        this.currentModalType = type;
    }
    
    resetDatabaseData() {
        this.globalStockpiles = [];
        this.globalInventories = {};
        this.globalValidItems = {};
    }
}

// Export a singleton instance
export const State = new StateManager();
