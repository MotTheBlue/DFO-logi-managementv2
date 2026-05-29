// stub out State and UIManager
global.State = {
    globalStockpiles: [{id: 1, name: "Regiment Stockpile", pinned: true}],
    globalInventories: {
        1: [
            {name: "Soldier Supplies", qty: "50", target: "100"},
            {name: "Petrol", qty: "47", target: "0"},
            {name: "Diesel", qty: "10", target: "0"}
        ]
    },
    globalItemsConfig: {"soldier supplies": 10, "petrol": 1, "diesel": 1}
};

global.UIManager = {
    escapeHtml: str => str,
    getDisplayName: str => str,
    getItemIconHtml: str => `<img>`
};

global.Settings = {
    get: key => false
};

global.InventoryManager = {
    aggregateInventory: function(rawInv) {
        let itemMap = {};
        rawInv.forEach(item => {
            let originalQty = parseInt(item.qty) || 0;
            let qty = originalQty;
            let isCrate = false;
            let itemName = item.name ? String(item.name).trim() : "Unknown Item";
            
            let baseName = itemName;
            let lower = baseName.toLowerCase();
            if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
            else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
            if (baseName !== itemName && baseName.length > 0) {
                isCrate = true;
            }
            
            if (!itemMap[itemName]) {
                itemMap[itemName] = { name: itemName, qty: 0, individualQty: 0, cratedQty: 0, target: parseInt(item.target) || 0, target_crates: parseInt(item.target_crates) || 0, _isNewMarked: item._isNewMarked };
            }
            
            itemMap[itemName].qty += qty;
            if (isCrate) itemMap[itemName].cratedQty += originalQty;
            else itemMap[itemName].individualQty += originalQty;
            if (parseInt(item.target) > 0) itemMap[itemName].target = parseInt(item.target);
            if (parseInt(item.target_crates) > 0) itemMap[itemName].target_crates = parseInt(item.target_crates);
            if (item._isNewMarked) itemMap[itemName]._isNewMarked = true;
        });
        return Object.values(itemMap);
    }
};

// Paste the populateGoals logic
let sp = State.globalStockpiles[0];
let inv = InventoryManager.aggregateInventory(State.globalInventories[sp.id] || []);

let allItems = inv.filter(i => parseInt(i.qty) > 0 || parseInt(i.target) > 0 || parseInt(i.target_crates) > 0);
allItems.sort((a, b) => {
    let aBaseName = a.name.toLowerCase().endsWith('(crate)') ? a.name.slice(0, -7).trim() : a.name.toLowerCase().endsWith('crate') ? a.name.slice(0, -5).trim() : a.name;
    let bBaseName = b.name.toLowerCase().endsWith('(crate)') ? b.name.slice(0, -7).trim() : b.name.toLowerCase().endsWith('crate') ? b.name.slice(0, -5).trim() : b.name;
    let aIsCrate = aBaseName !== a.name;
    let bIsCrate = bBaseName !== b.name;
    let aCm = State.globalItemsConfig[a.name.toLowerCase()] || State.globalItemsConfig[aBaseName.toLowerCase()] || 1;
    let bCm = State.globalItemsConfig[b.name.toLowerCase()] || State.globalItemsConfig[bBaseName.toLowerCase()] || 1;
    
    let aTarget = aIsCrate ? (parseInt(a.target_crates) || 0) * aCm : (parseInt(a.target) || 0);
    let bTarget = bIsCrate ? (parseInt(b.target_crates) || 0) * bCm : (parseInt(b.target) || 0);
    
    // Targets first
    if ((aTarget > 0) !== (bTarget > 0)) return bTarget > 0 ? 1 : -1;
    // Both have targets: sort by target desc
    if (aTarget > 0 && bTarget > 0 && aTarget !== bTarget) return bTarget - aTarget;
    
    // Then by qty desc
    let aQty = aIsCrate ? (parseInt(a.qty) || 0) * aCm : (parseInt(a.qty) || 0);
    let bQty = bIsCrate ? (parseInt(b.qty) || 0) * bCm : (parseInt(b.qty) || 0);
    return bQty - aQty;
});

let cardHtml = `<div class="goal-card">\n`;
allItems.forEach(item => {
    let q = parseInt(item.qty) || 0;
    
    let baseName = item.name;
    let lower = baseName.toLowerCase();
    if (lower.endsWith("(crate)")) baseName = baseName.substring(0, baseName.length - 7).trim();
    else if (lower.endsWith("crate")) baseName = baseName.substring(0, baseName.length - 5).trim();
    let isCrate = baseName !== item.name;
    let cm = State.globalItemsConfig[item.name.toLowerCase()] || State.globalItemsConfig[baseName.toLowerCase()] || 1;
    
    let tc = parseInt(item.target_crates) || 0;
    let ti = parseInt(item.target) || 0;
    
    let displayQty = q;
    let displayTarget = isCrate ? tc : ti;
    
    let statusClass = displayTarget > 0 ? (displayQty >= displayTarget ? 'goal-met' : displayQty >= displayTarget * 0.5 ? 'goal-halfway' : 'goal-under') : '';
    let iconHtml = UIManager.getItemIconHtml(item.name, 16);

    let tooltipContent = '';
    if (isCrate) {
        let totalQty = q * cm;
        let totalTarget = tc * cm;
        if (totalTarget > 0) {
            tooltipContent = `data-tooltip="${totalQty.toLocaleString()} / ${totalTarget.toLocaleString()} Total"`;
        } else if (totalQty > 0) {
            tooltipContent = `data-tooltip="${totalQty.toLocaleString()} Total"`;
        }
    } else if (cm > 1) {
        let totalCrates = Math.floor(q / cm);
        let targetCrates = Math.round(ti / cm);
        if (targetCrates > 0) {
            tooltipContent = `data-tooltip="${totalCrates.toLocaleString()} / ${targetCrates.toLocaleString()} Crates"`;
        } else if (totalCrates > 0) {
            tooltipContent = `data-tooltip="${totalCrates.toLocaleString()} Crates"`;
        }
    }

    let qtyHtml = displayTarget > 0
        ? `<span class="goal-text ${statusClass}">${displayQty.toLocaleString()} / ${displayTarget.toLocaleString()}</span>`
        : `<span style="color: white; font-weight: 600;">${displayQty.toLocaleString()}</span>`;

    cardHtml += `  <div class="goal-item">\n    ${item.name} | qtyHtml: ${qtyHtml}\n  </div>\n`;
});
cardHtml += `</div>`;
console.log(cardHtml);
