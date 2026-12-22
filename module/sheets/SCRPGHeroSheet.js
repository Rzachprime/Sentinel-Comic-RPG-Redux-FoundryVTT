import {CharacterSheetBehavior} from "./SCRPGCharacterSheet.js";
import {bindTokenArtEditor} from "../token-art-editor.js";
import {sceneStatusUpdate} from "../scene.js";
import {legacyMinionRosterView} from "../legacy-minion-roster.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ActorSheetV2} = foundry.applications.sheets;

/** Native Hero registration retains the historic sheet ID, SCRPG.SCRPGCharacterSheet. */
export class SCRPGCharacterSheet extends CharacterSheetBehavior(HandlebarsApplicationMixin(ActorSheetV2)) {
    static DEFAULT_OPTIONS = {
        classes:["SCRPG","sheet","actor","scrpg-hero-v2"],
        position:{width:800,height:720},
        window:{resizable:true},
        form:{submitOnChange:true,closeOnSubmit:false}
    };

    static TABS = {
        primary:{initial:"info",tabs:["info","powerabilities","auxiliary","summons","minions"].map(id=>({id}))}
    };
    static PARTS = {
        body:{template:"systems/scrpg/templates/sheets/heroCharacter-sheet.hbs",scrollable:[""]}
    };

    constructor({document,position,...options}={}) {
        const width=globalThis.innerWidth;
        const wide=document?.type==="hero" && !document.limited && position?.width==null && width>=960 &&
            game.settings.get("scrpg","heroSheetLayout")==="beta";
        const nextPosition=wide ? {...position,width:Math.min(1135,width-24)} : position;
        super({...options,document,...(nextPosition ? {position:nextPosition} : {})});
    }

    _configureRenderParts(options) {
        if (this.actor.type==="minion") {
            return {body:{template:"systems/scrpg/templates/sheets/minion-sheet.hbs",scrollable:[""]}};
        }
        return super._configureRenderParts(options);
    }

    get isV2() {return true;}

    async _prepareContext(options) {
        const context=await super._prepareContext(options);
        if (this.actor.type==="minion") {
            const legacyRoster=await legacyMinionRosterView(this.actor,entry=>
                foundry.applications.ux.TextEditor.implementation.enrichHTML(entry.system.description ?? "",{
                    relativeTo:entry,secrets:this.actor.isOwner
                }));
            return {...context,actor:this.actor,config:CONFIG.SCRPG,legacyRoster,
                cssClass:this.isEditable ? "editable" : "locked"};
        }
        const pending=Array.from(this.actor.items, item=>item.toObject());
        pending.sort((a,b)=>(a.sort??0)-(b.sort??0));
        return this._prepareCharacterContext({...context,actor:this.actor,items:pending,nativeHeroSheet:true,
            cssClass:this.isEditable ? "editable" : "locked"});
    }

    _replaceHTML(result, content, options) {
        // Foundry saves scroll inside a Handlebars part. The Hero scrolls on
        // the outer window-content instead; replacing the body can reset it.
        const {scrollTop, scrollLeft} = content;
        super._replaceHTML(result, content, options);
        if (!options.isFirstRender && result.body) {
            Object.assign(content, {scrollTop, scrollLeft});
        }
    }

    _attachPartListeners(partId, root, options) {
        super._attachPartListeners(partId,root,options);
        if (partId!=="body") return;
        const tabs=[...root.querySelectorAll('.sheet-tabs [data-tab]')];
        const group="primary";
        const active=tabs.some(tab=>tab.dataset.tab===this.tabGroups[group]) ? this.tabGroups[group] : "info";
        this.tabGroups[group]=active;
        for(const tab of tabs) {
            tab.dataset.action="tab";
            tab.dataset.group=group;
            tab.classList.toggle("active",tab.dataset.tab===active);
            // Keep the existing layout while providing native keyboard tab navigation.
            tab.setAttribute("role","button");
            tab.tabIndex=0;
            tab.addEventListener("keydown",event=>{
                if (!["Enter"," "].includes(event.key)) return;
                event.preventDefault();
                this.changeTab(tab.dataset.tab,group);
            });
        }
        for(const content of root.querySelectorAll('.sheet-body .tab[data-group="primary"]')) {
            content.classList.toggle("active",content.dataset.tab===active);
        }
        if (this.isEditable) {
            for (const portrait of root.querySelectorAll('img[data-edit="img"]')) portrait.dataset.action="editImage";
            for (const item of root.querySelectorAll(".item[data-item-id]")) item.classList.add("draggable");
        }
        if (this.actor.type === "hero") bindTokenArtEditor(this, root);
        this._bindCharacterListeners(root);
    }

    _toggleDisabled(disabled) {
        super._toggleDisabled(disabled);
        for (const arrow of this.element.querySelectorAll("[data-collection-available],[data-open-summon-link],[data-sidekick-command=open]")) arrow.disabled=false;
    }

    _onChangeForm(config,event) {
        const target=event.target;
        if (!this.isEditable || target?.matches?.("[data-summon-link-ability],[data-collection-field],[data-scrpg-local]")) return;
        if (target?.matches?.(".scene-update")) {
            const zone=target.value;
            if (Object.hasOwn(CONFIG.SCRPG.scenes,zone)) return this.actor.update(sceneStatusUpdate(this.actor.system,zone));
            return;
        }
        if (target?.matches?.(".status-die-update")) {
            const key=target.name?.split(".").at(-1);
            const value=target.value;
            if (!key || !Object.hasOwn(CONFIG.SCRPG.dieTypes,value)) return;
            return this.actor.system.dividedStatus ? this._updateDividedStatusDie(key,value) : this._updateBookStatusDie(key,value);
        }
        return super._onChangeForm(config,event);
    }

    _processFormData(event,form,formData) {
        // A blur/change saves the changed named element, not a stale copy of every
        // field in hidden tabs. Preserve native full submission for portrait tools.
        if (event?.type!=="change") return super._processFormData(event,form,formData);
        const path=event.target?.name;
        if (!path || !Object.hasOwn(formData.object,path)) return {};
        return foundry.utils.expandObject({[path]:formData.object[path]});
    }

    _sortCharacterItem(event,item) {
        const targetId=event.target.closest("[data-item-id]")?.dataset.itemId;
        if (!targetId || !this.actor.items.has(targetId)) return null;
        return this._onSortItem(event,item);
    }

    _createCharacterItem(_event,itemData) {
        return this.actor.createEmbeddedDocuments("Item",[itemData]);
    }

    checkDropTarget(event,target) {
        return Boolean(event.target?.closest?.("."+target));
    }
}
