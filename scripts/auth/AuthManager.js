import { supabaseClient, SUPABASE_ANON_KEY } from '../api/SupabaseClient.js';
import { State } from '../core/State.js';
import { UIManager } from '../ui/UIManager.js';
import { DatabaseManager } from '../db/DatabaseManager.js';

const DISCORD_CLIENT_ID = '1506417402211205151';

export class AuthManager {

    static async initializeAuth() {
        // 1. Check if we just returned from Discord OAuth
        const hash = window.location.hash;
        if (hash && hash.includes('access_token=')) {
            const params = new URLSearchParams(hash.substring(1));
            const accessToken = params.get('access_token');
            if (accessToken) {
                // Clear the hash immediately
                window.history.replaceState(null, null, window.location.pathname);
                await this.exchangeTokenWithEdgeFunction(accessToken);
                return; // The function reloads the page on success
            }
        }

        // 2. Normal load: Check if we have a custom token
        const customToken = localStorage.getItem('custom_discord_token');
        if (customToken) {
            await this.handleSessionState(true);
        } else {
            await this.handleSessionState(false);
        }
    }

    static async exchangeTokenWithEdgeFunction(discordToken) {
        UIManager.showToast("Authenticating with Discord...", "info");
        try {
            const response = await fetch('https://ycvoizbvjmibqklyfhfx.supabase.co/functions/v1/discord-auth', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
                },
                body: JSON.stringify({ discord_token: discordToken })
            });

            if (!response.ok) {
                throw new Error("Failed to verify Discord token.");
            }

            const data = await response.json();
            
            if (data.supabase_token) {
                localStorage.setItem('custom_discord_token', data.supabase_token);
                localStorage.setItem('discord_user', JSON.stringify(data.user));
                
                UIManager.showToast("Authentication successful! Reloading...", "success");
                setTimeout(() => window.location.reload(), 1000);
            } else {
                throw new Error(data.error || "Unknown authentication error");
            }
        } catch (error) {
            console.error("Auth Exchange Error:", error);
            UIManager.showToast("Authentication failed: " + error.message, "error");
        }
    }

    static async handleSessionState(isLoggedIn) {
        try {
            const loginBtn = document.getElementById('loginBtn');
            const logoutBtn = document.getElementById('logoutBtn');
            const tableBody = document.getElementById('tableBody');
            const uploadWrapper = document.getElementById('uploadWrapper');

            if (isLoggedIn) {
                const discordUser = JSON.parse(localStorage.getItem('discord_user') || '{}');
                let discordId = discordUser.discord_id;
                
                if (discordUser.avatar) {
                    discordUser.avatar_url = `https://cdn.discordapp.com/avatars/${discordId}/${discordUser.avatar}.png`;
                } else if (discordId) {
                    discordUser.avatar_url = `https://cdn.discordapp.com/embed/avatars/${(BigInt(discordId) >> 22n) % 6n}.png`;
                }

                State.globalUser = discordUser;

                const { data: userData, error: userError } = await supabaseClient
                    .from('users')
                    .select('access_level, has_access, is_pending')
                    .eq('discord_id', discordId)
                    .maybeSingle();

                if (!userData || userData.is_pending || !userData.has_access) {
                    let msg = !userData ? "⛔ Access Denied. Account not found." 
                            : userData.is_pending ? "⏳ Your account is currently pending administrator verification." 
                            : "⛔ Access Denied. You do not have authorization to view this website.";
                    
                    State.globalUserRole = null;
                    if (loginBtn) loginBtn.style.display = 'none';
                    if (uploadWrapper) uploadWrapper.style.display = 'none';

                    const discordName = discordUser.name || 'User';
                    const userBadge = document.getElementById('userBadge');
                    if (userBadge) {
                        let avatarHtml = discordUser.avatar_url ? `<img src="${UIManager.escapeHtml(discordUser.avatar_url)}" style="width:28px; height:28px; border-radius:50%; margin-right:8px; vertical-align:middle;">` : '';
                        userBadge.innerHTML = `<div style="display:flex; align-items:center;">${avatarHtml}<span style="font-size:14px; margin-right: 8px;">${UIManager.escapeHtml(discordName)}</span> <button class="btn btn-danger" style="height:28px; padding: 0 10px; font-size:12px; border-radius: 6px;" onclick="signOut()" title="Logout"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right: 4px;"><path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>Logout</button></div>`;
                        userBadge.style.display = 'flex';
                        userBadge.style.alignItems = 'center';
                    }
                    
                    document.querySelectorAll('.filters input, .filters select').forEach(el => el.disabled = true);
                    
                    const accountStatusSection = document.getElementById('accountStatusSection');
                    const accountStatusMessage = document.getElementById('accountStatusMessage');
                    if (accountStatusSection && accountStatusMessage) {
                        accountStatusMessage.innerHTML = msg;
                        accountStatusSection.style.display = 'flex';
                    }

                    const facilityCard = document.getElementById('facilityDatabaseCard');
                    if (facilityCard) facilityCard.style.display = 'none';
                    
                    const globalInventoryCard = document.getElementById('globalInventoryCard');
                    if (globalInventoryCard) globalInventoryCard.style.display = 'none';
                    
                    const crateSettingsCard = document.getElementById('crateSettingsCard');
                    if (crateSettingsCard) crateSettingsCard.style.display = 'none';

                    const stockpileDatabaseCard = document.getElementById('stockpileDatabaseCard');
                    if (stockpileDatabaseCard) stockpileDatabaseCard.style.display = 'none';

                    const goalsSection = document.getElementById('goalsSection');
                    if (goalsSection) goalsSection.style.display = 'none';

                    const pinnedItemsSection = document.getElementById('pinnedItemsSection');
                    if (pinnedItemsSection) pinnedItemsSection.style.display = 'none';
                    
                    const managerDashboardHeader = document.getElementById('managerDashboardHeader');
                    if (managerDashboardHeader) managerDashboardHeader.style.display = 'none';
                    
                    return;
                }
                
                State.globalUserRole = userData.access_level || 'recruit';

                if (loginBtn) loginBtn.style.display = 'none';
                let isUserOrHigher = State.globalUserRole === 'admin' || State.globalUserRole === 'manager' || State.globalUserRole === 'user';
                if (uploadWrapper) uploadWrapper.style.display = isUserOrHigher ? 'flex' : 'none';

                const discordName = discordUser.name || 'User';

                const userBadge = document.getElementById('userBadge');
                let roleText = 'Recruit';
                let roleClass = 'role-basic';
                let clickAttr = '';

                if (State.globalUserRole === 'admin') {
                    roleText = 'Admin ▾';
                    roleClass = 'role-admin';
                    clickAttr = `onclick="window.toggleAdminMenu && window.toggleAdminMenu(this)"`;
                    
                    if (!window.toggleAdminMenu) {
                        window.toggleAdminMenu = function(el) {
                            let menu = el.nextElementSibling;
                            if (menu && menu.classList.contains('admin-menu')) {
                                if (menu.style.display === 'none' || menu.style.display === '') {
                                    menu.style.display = 'block';
                                } else {
                                    menu.style.display = 'none';
                                }
                            }
                        };
                        document.addEventListener('click', function(e) {
                            if (!e.target.closest('.admin-dropdown-wrapper')) {
                                document.querySelectorAll('.admin-menu').forEach(m => {
                                    m.style.display = 'none';
                                });
                            }
                        });
                    }
                } else if (State.globalUserRole === 'manager') {
                    roleText = 'Manager';
                    roleClass = 'role-manager';
                    clickAttr = `onclick="window.location.href='/managers.html'"`;
                } else if (State.globalUserRole === 'user') {
                    roleText = 'User';
                    roleClass = 'role-basic';
                }

                if (State.globalUserRole === 'manager') {
                    clickAttr = ``; // Redirect to managers page is no longer a thing
                }

                let roleHtml = `<span class="role ${roleClass}" ${clickAttr} style="cursor:pointer;">${roleText}</span>`;
                
                if (State.globalUserRole === 'admin') {
                    roleHtml = `
                    <div class="admin-dropdown-wrapper" style="position: relative; display: inline-block;">
                        ${roleHtml}
                        <div class="admin-menu" style="position: absolute; top: 100%; left: 0; margin-top: 8px; background: #222; border: 1px solid var(--panel-border); border-radius: 2px; overflow: hidden; display: none; z-index: 100;">
                            <a href="admin/admin.html" style="display: flex; align-items: center; gap: 6px; padding: 8px 12px; color: white; text-decoration: none; font-size: 12px; white-space: nowrap; border-bottom: 1px solid var(--panel-border);" onmouseover="this.style.background='#2a2a2a'" onmouseout="this.style.background='transparent'">
                                <i data-lucide="shield-alert" style="width:14px; height:14px;"></i>
                                Admin Dashboard
                                <span id="adminPendingUsersDot" class="indicator-dot" style="display:none;"></span>
                            </a>
                        </div>
                    </div>`;
                }

                if (userBadge) {
                    let avatarHtml = discordUser.avatar_url ? `<img src="${UIManager.escapeHtml(discordUser.avatar_url)}" style="width:28px; height:28px; border-radius:50%; margin-left:8px; margin-right:8px; vertical-align:middle;">` : '';
                    userBadge.innerHTML = `${roleHtml} ${avatarHtml} <span style="font-size:14px; margin-right: 8px;">${UIManager.escapeHtml(discordName)}</span> <button class="btn btn-danger" style="height:28px; padding: 0 10px; font-size:12px; border-radius: 6px;" onclick="signOut()" title="Logout"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right: 4px;"><path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>Logout</button>`;
                    userBadge.style.display = 'flex';
                    userBadge.style.alignItems = 'center';
                    if (window.lucide) window.lucide.createIcons();
                }

                let hasManagerAccess = State.globalUserRole === 'admin' || State.globalUserRole === 'manager';

                if (hasManagerAccess) {
                    supabaseClient.from('pending_stockpiles').select('id', { count: 'exact', head: true }).then(({ count, error }) => {
                        if (!error && count > 0) {
                            let dot = document.getElementById('pendingApprovalsDot');
                            if (dot) {
                                dot.style.display = 'inline-flex';
                                dot.textContent = count;
                            }
                            let mDot = document.getElementById('pendingApprovalsModalDot');
                            if (mDot) {
                                mDot.style.display = 'inline-flex';
                                mDot.textContent = count;
                            }
                        }
                    });

                    if (State.globalUserRole === 'admin') {
                        supabaseClient.from('users').select('discord_id', { count: 'exact', head: true }).eq('access_level', 'recruit').then(({ count, error }) => {
                            if (!error && count > 0) {
                                let dot = document.getElementById('adminPendingUsersDot');
                                if (dot) {
                                    dot.style.display = 'inline-flex';
                                    dot.textContent = count;
                                }
                            }
                        });
                    }
                }

                const fdCard = document.getElementById('facilityDatabaseCard');
                if (fdCard) {
                    fdCard.style.display = hasManagerAccess ? 'flex' : 'none';
                }

                const giCard = document.getElementById('globalInventoryCard');
                const csCard = document.getElementById('crateSettingsCard');
                if (giCard) {
                    giCard.style.display = hasManagerAccess ? 'flex' : 'none';
                }
                if (csCard) {
                    csCard.style.display = hasManagerAccess ? 'flex' : 'none';
                }
                
                const accountStatusSection = document.getElementById('accountStatusSection');
                if (accountStatusSection) accountStatusSection.style.display = 'none';

                const sdCard = document.getElementById('stockpileDatabaseCard');
                if (sdCard) {
                    sdCard.style.display = 'flex';
                }

                const goalsSection = document.getElementById('goalsSection');
                if (goalsSection) goalsSection.style.display = 'block';

                const pinnedItemsSection = document.getElementById('pinnedItemsSection');
                if (pinnedItemsSection) pinnedItemsSection.style.display = 'block';

                const managerDashboardHeader = document.getElementById('managerDashboardHeader');
                if (managerDashboardHeader) managerDashboardHeader.style.display = hasManagerAccess ? 'flex' : 'none';

                document.querySelectorAll('.filters input, .filters select').forEach(el => el.disabled = false);

                if (tableBody) tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 30px;">⏳ Fetching database...</td></tr>';
                DatabaseManager.fetchDatabase();

            } else {
                State.globalUser = null;
                State.globalUserRole = null;
                if (loginBtn) loginBtn.style.display = 'flex';
                if (logoutBtn) logoutBtn.style.display = 'none';
                if (uploadWrapper) uploadWrapper.style.display = 'none';

                const userBadge = document.getElementById('userBadge');
                if (userBadge) userBadge.style.display = 'none';

                document.querySelectorAll('.filters input, .filters select').forEach(el => el.disabled = true);
                
                const accountStatusSection = document.getElementById('accountStatusSection');
                const accountStatusMessage = document.getElementById('accountStatusMessage');
                if (accountStatusSection && accountStatusMessage) {
                    accountStatusMessage.innerHTML = "🔒 Please log in using Discord to view the database.";
                    accountStatusSection.style.display = 'flex';
                }

                const facilityCard = document.getElementById('facilityDatabaseCard');
                if (facilityCard) facilityCard.style.display = 'none';
                
                const globalInventoryCard = document.getElementById('globalInventoryCard');
                if (globalInventoryCard) globalInventoryCard.style.display = 'none';
                
                const crateSettingsCard = document.getElementById('crateSettingsCard');
                if (crateSettingsCard) crateSettingsCard.style.display = 'none';

                const stockpileDatabaseCard = document.getElementById('stockpileDatabaseCard');
                if (stockpileDatabaseCard) stockpileDatabaseCard.style.display = 'none';

                const goalsSection = document.getElementById('goalsSection');
                if (goalsSection) goalsSection.style.display = 'none';

                const pinnedItemsSection = document.getElementById('pinnedItemsSection');
                if (pinnedItemsSection) pinnedItemsSection.style.display = 'none';
            }
        } catch (error) {
            console.error("Error in handleSessionState:", error);
            UIManager.showToast("An internal error occurred while loading the application.", "error");
        }
    }

    static signInWithDiscord() {
        const redirectUrl = encodeURIComponent(window.location.origin + window.location.pathname);
        const discordAuthUrl = `https://discord.com/api/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&redirect_uri=${redirectUrl}&response_type=token&scope=identify%20guilds`;
        window.location.href = discordAuthUrl;
    }

    static signOut() {
        localStorage.removeItem('custom_discord_token');
        localStorage.removeItem('discord_user');
        window.location.reload();
    }
}
