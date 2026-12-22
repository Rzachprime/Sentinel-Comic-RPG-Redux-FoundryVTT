import {campaignMediaPath} from "./campaign-journal.js";

// Foundry permits a native popout broadcast for Trusted Players and above.
// Standard Players can explicitly share owned artwork via normal public chat.
export function artworkShareMode(user, actor, source, chat = true) {
    const path = campaignMediaPath(source, true);
    if (!user || !path || actor?.documentName !== "Actor") return null;
    if (!user.isGM && !actor.testUserPermission(user, "OWNER")) return null;
    const kind = source === actor.img ? "Character portrait" :
        (source === actor.token?.texture?.src || source === actor.prototypeToken?.texture?.src) ? "Token artwork" : null;
    if (!kind) return null;
    if (user.isGM || user.hasRole?.("TRUSTED")) return {mode:"popout", path, kind};
    return chat ? {mode:"chat", path, kind} : null;
}

export async function addArtworkSharing(viewer, root) {
    const uuid = viewer.options?.uuid;
    const source = viewer.options?.src;
    if (!uuid || !root?.querySelector || root.querySelector("[data-scrpg-art-share]")) return;
    const actor = await foundry.utils.fromUuid(uuid).catch(() => null);
    const getMode = () => artworkShareMode(game.user, actor, source,
        foundry.documents.ChatMessage.canUserCreate(game.user));
    const available = getMode();
    if (!available || !root.isConnected || root.querySelector("[data-scrpg-art-share]")) return;
    const header = root.querySelector(".window-header");
    if (!header) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "scrpg-share-artwork";
    button.dataset.scrpgArtShare = "";
    button.textContent = "Share with Everyone";
    button.title = available.mode === "popout" ? "Open this picture for everyone connected" : "Post this picture in public chat";
    button.addEventListener("click", async () => {
        if (button.disabled) return;
        const mode = getMode();
        if (!mode) return ui.notifications.warn("You no longer have permission to share this artwork.");
        button.disabled = true;
        try {
            if (mode.mode === "popout") {
                const users = Array.from(game.users).filter(user => user.active && user.id !== game.user.id).map(user => user.id);
                if (!users.length) return ui.notifications.warn("No one else is connected to receive this artwork.");
                // Share only the image. Native title permissions still apply;
                // never put the source Actor's name or caption in the payload.
                return viewer.shareImage({users, image:mode.path, title:mode.kind, caption:"", uuid:"", showTitle:false});
            }
            const card = document.createElement("div");
            card.className = "scrpg-shared-character-art";
            const label = document.createElement("strong");
            label.textContent = mode.kind;
            const open = document.createElement("button");
            open.type = "button";
            open.className = "scrpg-open-shared-art";
            open.setAttribute("aria-label","Open full-size " + mode.kind.toLowerCase());
            const image = document.createElement("img");
            image.setAttribute("src",mode.path);
            image.alt = mode.kind;
            open.append(image);
            card.append(label,open);
            return await foundry.documents.ChatMessage.create({content:card.outerHTML,whisper:[]});
        } catch {
            ui.notifications.warn("The artwork could not be shared.");
        } finally {
            button.disabled = false;
        }
    });
    header.append(button);
}

export function bindSharedArtworkChat(_message, root) {
    for (const button of root.querySelectorAll?.(".scrpg-shared-character-art .scrpg-open-shared-art") ?? []) {
        button.onclick = event => {
            event.preventDefault();
            const src = campaignMediaPath(button.querySelector("img")?.getAttribute("src"), true);
            if (!src) return;
            const {ImagePopout} = foundry.applications.apps;
            void new ImagePopout({src, window:{title:"Shared artwork"}}).render({force:true});
        };
    }
}

export function registerArtworkSharing() {
    Hooks.on("renderImagePopout", (viewer, root) => { void addArtworkSharing(viewer, root); });
    Hooks.on("renderChatMessageHTML", bindSharedArtworkChat);
}
