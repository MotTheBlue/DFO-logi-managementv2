import { supabaseClient } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

export class UploadManager {
    static async processUpload(isFacilityBtn = false) {
        const isFacility = isFacilityBtn;
        const text = document.getElementById('csvInput').value.trim();
        if (!text) { UIManager.showToast("Input is empty.", "error"); return; }
        
        const lines = text.split("\n").map(l => l.trim()).filter(l => l !== "");
        const firstLine = lines[0].split(",");
        if (firstLine.length < 2) { UIManager.showToast("Invalid first line format.", "error"); return; }
        
        const metaParts = firstLine[0].split(" - ");
        if (metaParts.length < 4) { UIManager.showToast("Invalid metadata format.", "error"); return; }
        
        const hex = metaParts[0].trim();
        const poi = metaParts[1].trim();
        const type = metaParts[2].trim();
        
        if (type.includes("-")) {
            UIManager.showToast("Invalid data type: Type cannot contain hyphens (-).", "error");
            return;
        }
        
        let nameParts = metaParts.slice(3);
        let coords = "";
        let lastPart = nameParts[nameParts.length - 1];
        
        if (lastPart && lastPart.includes("X:") && lastPart.includes("Y:")) {
            coords = nameParts.pop().trim();
        }
        const name = nameParts.join(" - ").trim();
        
        let parsedItems = [];
        let parsedItemNames = [];
        
        for (let i = 1; i < lines.length; i++) {
            let line = lines[i];
            if (line === "END OF ENTRY") continue;
            let lastCommaIdx = line.lastIndexOf(",");
            if (lastCommaIdx === -1) continue;
            
            let itemName = line.substring(0, lastCommaIdx).trim();
            let qty = line.substring(lastCommaIdx + 1).trim();
            parsedItems.push({ name: itemName, qty: qty, target: "0" });
            parsedItemNames.push(itemName);
        }
        
        let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';

        if (!State.globalTemplates[type]) {
            if (hasManagerAccess) {
                const { error: tErr } = await supabaseClient.from('templates').insert({ type: type, items: parsedItemNames });
                if (tErr) { UIManager.showToast("Error creating template: " + tErr.message, "error"); return; }
                State.globalTemplates[type] = parsedItemNames;
                UIManager.showToast(`Created new validation template for type: ${type}`, "success");
            } else {
                UIManager.showToast(`Warning: '${type}' is a new custom type and will require manager review.`, "info");
            }
        } else {
            let templateItems = State.globalTemplates[type];
            for (let item of parsedItemNames) {
                if (!templateItems.includes(item)) {
                    if (hasManagerAccess) {
                        UIManager.showToast(`Validation Failed: '${item}' is not a valid item for a '${type}' stockpile.`, "error");
                        return;
                    }
                    // For standard users, we just let it go to pending for review
                }
            }
        }
        
        const isPublic = name.toLowerCase().includes("public");
        const uploaderName = State.globalUser?.name || 'User';
        let existingSp = State.globalStockpiles.find(s => s.hex === hex && s.poi === poi && s.type === type && s.name === name && !!s.is_facility === isFacility);
        
        let scode = null;
        if (!isPublic) {
            if (existingSp) {
                scode = existingSp.scode;
            } else {
                let validCode = false;
                while (!validCode) {
                    scode = await UIManager.customPrompt("This is a private/regiment stockpile. Please enter a 6-digit access code:", "");
                    if (scode === null) {
                        UIManager.showToast("Upload cancelled.", "info");
                        return; // user cancelled
                    }
                    if (/^\d{6}$/.test(scode)) {
                        validCode = true;
                    } else {
                        await UIManager.customPrompt("Invalid code! It must be exactly 6 digits. Press Confirm to try again.", "");
                    }
                }
            }
        }
        
        if (existingSp) {
            let existingInv = State.globalInventories[existingSp.id] || [];
            let newInv = parsedItems.map(pItem => {
                let eItem = existingInv.find(e => e.name === pItem.name);
                return { name: pItem.name, qty: pItem.qty, target: eItem ? eItem.target : "0" };
            });
            
            existingInv.forEach(eItem => {
                if (eItem.target !== "0" && !newInv.find(n => n.name === eItem.name)) {
                    newInv.push({ name: eItem.name, qty: "0", target: eItem.target });
                }
            });
            
            const { error } = await supabaseClient.from('stockpiles').update({
                inventory: newInv,
                coords: coords || existingSp.coords,
                last_modified: new Date().toISOString(),
                uploaded_by: uploaderName,
                uploader_avatar: State.globalUser?.avatar_url || ''
            }).eq('id', existingSp.id);

            if (error) {
                UIManager.showToast("Failed to update: " + error.message, "error");
            } else {
                UIManager.showToast(`Stockpile updated successfully!`, "success");
                document.getElementById('uploadModal').style.display = 'none';
                document.getElementById('csvInput').value = '';
                DatabaseManager.fetchDatabase();
            }
        } else {
            const newSp = {
                hex: hex, poi: poi, type: type, name: name, coords: coords,
                is_facility: isFacility, scode: scode, inventory: parsedItems,
                uploaded_by: uploaderName,
                uploader_avatar: State.globalUser?.avatar_url || ''
            };
            
            if (hasManagerAccess) {
                newSp.pinned = isFacility ? true : false;
                const { error } = await supabaseClient.from('stockpiles').insert(newSp);
                
                if (error) UIManager.showToast("Failed to upload: " + error.message, "error");
                else {
                    UIManager.showToast(`Created new ${isFacility ? 'facility' : 'stockpile'}: ${name}`, "success");
                    document.getElementById('uploadModal').style.display = 'none';
                    document.getElementById('csvInput').value = '';
                    DatabaseManager.fetchDatabase(); 
                }
            } else {
                // Check if they already have 2 or more pending
                if (State.globalUser && State.globalUser.discord_id) {
                    const { data: existingPending, error: countErr } = await supabaseClient
                        .from('pending_stockpiles')
                        .select('*')
                        .eq('uploader_id', State.globalUser.discord_id);
                        
                    if (existingPending) {
                        let match = existingPending.find(s => s.name === name && s.hex === hex && s.poi === poi);
                        if (match) {
                            newSp.uploader_id = State.globalUser.discord_id;
                            const { error: updErr } = await supabaseClient.from('pending_stockpiles').update(newSp).eq('id', match.id);
                            if (updErr) UIManager.showToast("Failed to update pending stockpile: " + updErr.message, "error");
                            else {
                                UIManager.showToast(`Updated pending stockpile ${name}!`, "success");
                                document.getElementById('uploadModal').style.display = 'none';
                                document.getElementById('csvInput').value = '';
                            }
                            return;
                        }

                        if (existingPending.length >= 2) {
                            UIManager.showToast("You have reached the maximum limit of 2 pending stockpile uploads. Wait for manager approval.", "error");
                            return;
                        }
                    }
                }

                newSp.uploader_id = State.globalUser?.discord_id;
                const { error } = await supabaseClient.from('pending_stockpiles').insert(newSp);
                
                if (error) UIManager.showToast("Failed to submit to pending queue: " + error.message, "error");
                else {
                    UIManager.showToast(`Submitted ${name} for manager approval!`, "success");
                    document.getElementById('uploadModal').style.display = 'none';
                    document.getElementById('csvInput').value = '';
                }
            }
        }
    }
}
