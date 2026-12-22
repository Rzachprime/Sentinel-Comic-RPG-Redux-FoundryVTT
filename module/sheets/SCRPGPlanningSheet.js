import {bindEnvironmentSceneSetup,unbindEnvironmentSceneSetup} from "../environment-scene-setup.js";
import {openTokenArtEditor} from "../token-art-editor.js";
import {bindTwistLog} from "../twist-logs.js";
import {bindEncounterRoster,planningRoster} from "./SCRPGEncounterSheets.js";
import {createPrivateCampaignJournal} from "./SCRPGCampaignJournalSheet.js";
import {withChallengeSheet} from "./challenge-sheet.js";
import {bindEnvironmentSheet,prepareEnvironmentView} from "./environment-sheet.js";
import {bindNativeSceneSheet,sceneInitiativeFor,sceneSheetContext} from "./scene-sheet-controls.js";
import * as dice from "../dice.js";

const {HandlebarsApplicationMixin}=foundry.applications.api;
const templates={adventure:"adventure-planner",challenge:"challenge-planner",environment:"environment-sheet",scene:"scene-sheet"};
const warn=error=>ui.notifications.warn(error.message ?? error);
const canWrite=sheet=>sheet.isEditable && sheet.actor.isOwner;
const environmentItemTypes=new Set(["environmentTwist","heroMinion","minionForm"]);
const zoneKinds=/^(?:green|yellow|red)(?:minor|major)$/;
const appRender=sheet=>sheet?.render(sheet.isV2 ? {force:true} : true);

class PlanningSheetBase extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    static DEFAULT_OPTIONS={
        classes:["SCRPG","scrpg-planning","scrpg-planning-v2","actor"],
        position:{width:780,height:730},
        window:{resizable:true},
        form:{submitOnChange:true,closeOnSubmit:false}
    };

    get isV2() {return true;}

    _configureRenderParts(_options) {
        return {body:{template:"systems/scrpg/templates/sheets/"+templates[this.actor.type]+".hbs",scrollable:[""]}};
    }

    async _prepareContext(options) {
        return this.getData(await super._prepareContext(options));
    }

    async getData(context) {
        const actor=this.actor;
        const data={...context,actor,config:CONFIG.SCRPG,plan:actor.system,nativePlanning:true,
            editable:canWrite(this),gm:Boolean(game.user?.isGM)};
        if (actor.type==="scene") return {...data,...await sceneSheetContext(this)};
        if (actor.type==="adventure") return {...data,roster:await planningRoster(actor)};
        if (actor.type==="environment") {
            const items=Array.from(actor.items).map(item=>item.toObject());
            data.actor={name:actor.name,uuid:actor.uuid,img:actor.img,type:actor.type,system:actor.system,flags:actor.flags,
                environmentTwist:items.filter(i=>i.type==="environmentTwist"),
                heroMinion:items.filter(i=>i.type==="heroMinion"),
                minionForm:items.filter(i=>i.type==="minionForm")};
            data.canPlanTokenArt=data.editable && !actor.isToken;
            data.environmentOnNotes=data.gm && this._environmentTab==="minions";
            await prepareEnvironmentView(data,actor,game.user,
                foundry.applications.ux.TextEditor.implementation.enrichHTML.bind(foundry.applications.ux.TextEditor.implementation));
        }
        return data;
    }

    _attachPartListeners(partId,element,options) {
        super._attachPartListeners(partId,element,options);
        if (partId==="body") this.activateListeners(element);
    }

    activateListeners(root) {
        const {type}=this.actor;
        if (type==="scene") bindNativeSceneSheet(this,root);
        if (type==="adventure") {
            bindEncounterRoster(this,root);
            root.querySelector("[data-adventure-pages]")?.addEventListener("click",()=>void this.openAdventurePages().catch(warn));
        }
        if (type==="environment") this.bindEnvironment(root);
        else bindTwistLog(this,root);
    }

    _toggleDisabled(disabled) {
        super._toggleDisabled(disabled);
        if (!disabled) return;
        const readonlyNav='[data-encounter-command="open"],[data-challenge-action="challenge"],'+
            '[data-challenge-action="guidelines"],[data-challenge-action="open-next"]';
        for (const button of this.element.querySelectorAll(readonlyNav)) button.disabled=false;
    }

    _onChangeForm(formConfig,event) {
        if (!canWrite(this) || !event.target?.name || event.target.matches("[data-scrpg-local]")) return;
        return super._onChangeForm(formConfig,event);
    }

    async _onClose(options) {
        if (this.actor.type==="environment") unbindEnvironmentSceneSetup(this.element);
        return super._onClose(options);
    }

    get canEditSceneTracker() {return this.actor.type==="scene" && canWrite(this);}
    get canEditSceneInitiative() {return this.canEditSceneTracker;}
    addSceneParticipant(uuid) {return sceneInitiativeFor(this).add(uuid);}

    async _onDrop(event) {
        if (this.canEditSceneInitiative && event.target?.closest?.("[data-scene-initiative-drop]")) {
            const data=foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
            // Keep exact linked-token UUIDs: resolving an Actor first can collapse a linked
            // token to its world Actor and lose its distinct Initiative identity.
            if (typeof data.uuid==="string" && (data.type==="Actor" || data.type==="Token")) {
                if (Hooks.call("dropActorSheetData",this.actor,this,data)===false) return;
                try {return await this.addSceneParticipant(data.uuid);}
                catch(error){warn(error);return;}
            }
        }
        return super._onDrop(event);
    }

    async _onDropActor(event,actor) {
        if (!this.canEditSceneInitiative || !event.target.closest("[data-scene-initiative-drop]")) return null;
        const uuid=actor.isToken ? actor.token?.uuid ?? actor.uuid : actor.uuid;
        try {return (await this.addSceneParticipant(uuid)) ? actor : null;}
        catch(error){warn(error);return null;}
    }

    _onDropItem(event,item) {
        if (!canWrite(this) || this.actor.type!=="environment" || !environmentItemTypes.has(item.type)) return null;
        return super._onDropItem(event,item);
    }

    async _onDropFolder(_event,folder) {
        if (!canWrite(this) || this.actor.type!=="environment" || folder.type!=="Item") return [];
        const items=await Promise.all(folder.contents.map(item=>item.toObject ? item : fromUuid(item.uuid)));
        const data=items.filter(item=>environmentItemTypes.has(item?.type)).map(item=>{
            const copy=item.toObject();
            delete copy._id;
            return copy;
        });
        return data.length && canWrite(this) ? this.actor.createEmbeddedDocuments("Item",data) : [];
    }

    bindEnvironment(root) {
        if (canWrite(this)) for (const row of root.querySelectorAll(".item[data-item-id]")) row.classList.add("draggable");
        bindEnvironmentSheet(this,root,dice);
        bindEnvironmentSceneSetup(this,root);
        const selectTab=control=>{
            const next=control?.dataset.tab;
            if (next!=="info" && !(next==="minions" && game.user.isGM)) return;
            this._environmentTab=next;
            for (const tab of root.querySelectorAll("nav[data-group=primary] [data-tab]")) {
                tab.classList.toggle("active",tab===control);
                tab.setAttribute("aria-current",String(tab===control));
            }
            for (const tab of root.querySelectorAll(".sheet-body > .tab[data-tab]"))
                tab.classList.toggle("active",tab.dataset.tab===next);
        };
        root.addEventListener("keydown",event=>{
            const control=event.target.closest("nav[data-group=primary] [data-tab]");
            if (control && ["Enter"," "].includes(event.key)) {event.preventDefault();selectTab(control);}
        });
        root.addEventListener("click",event=>{
            const tab=event.target.closest("nav[data-group=primary] [data-tab]");
            if (tab) {event.preventDefault();selectTab(tab);return;}
            const control=event.target.closest(".create-twist,.item-create,.item-manage,.roll-item,.roll-minion,.downgrade-minion,.upgrade-minion,.delete-all,[data-planning-token-art],img[data-edit=img]");
            if (!control || !canWrite(this)) return;
            event.preventDefault();
            void this.useEnvironmentControl(control).catch(warn);
        });
        root.addEventListener("contextmenu",event=>{
            const row=event.target.closest(".item[data-item-id]");
            if (!row || !canWrite(this) || event.target.closest("input,textarea,select,[contenteditable]")) return;
            event.preventDefault();
            void this.manageEnvironmentItem(row.dataset.itemId).catch(warn);
        });
    }

    async useEnvironmentControl(control) {
        const actor=this.actor;
        const type=control.dataset.type;
        const item=actor.items.get(control.closest(".item")?.dataset.itemId);
        if (control.matches("[data-planning-token-art]") && !actor.isToken) return openTokenArtEditor(actor);
        if (control.matches("img[data-edit=img]")) {
            const Picker=foundry.applications.apps.FilePicker.implementation;
            return new Picker({type:"image",current:actor.img,callback:path=>{
                if (canWrite(this) && path) void actor.update({img:path}).catch(warn);
            }}).browse(actor.img || undefined);
        }
        if (control.matches(".create-twist") && zoneKinds.test(control.dataset.aux)) {
            return actor.createEmbeddedDocuments("Item",[{
                type:"environmentTwist",name:game.i18n.localize("SCRPG.sheet.newItem"),system:{type:control.dataset.aux}
            }]);
        }
        if (control.matches(".item-create") && ["heroMinion","minionForm"].includes(type)) {
            const base=game.i18n.localize(type==="heroMinion" ? "SCRPG.sheet.newMinion" : "SCRPG.sheet.newItem");
            const name=type==="heroMinion" ? base+" "+(actor.items.filter(i=>i.type===type).length+1) : base;
            return actor.createEmbeddedDocuments("Item",[{type,name}]);
        }
        if (control.matches(".delete-all") && type==="heroMinion") {
            const ids=actor.items.filter(i=>i.type===type).map(i=>i.id);
            if (ids.length && await foundry.applications.api.DialogV2.confirm({window:{title:"Delete all Minions?"},
                content:"<p>Remove the legacy Minion records from this Environment?</p>",rejectClose:false}) && canWrite(this)) {
                return actor.deleteEmbeddedDocuments("Item",ids);
            }
        }
        if (!environmentItemTypes.has(item?.type)) return;
        if (control.matches(".item-manage")) return this.manageEnvironmentItem(item.id);
        if (control.matches(".roll-item")) return dice.ItemRoll(item);
        if (item.type!=="heroMinion") return;
        const die=item.system.dieType;
        if (control.matches(".roll-minion")) return dice.SingleCheck(die,"minion",item.name,actor);
        const shift=control.matches(".downgrade-minion") ? -2 : control.matches(".upgrade-minion") ? 2 : 0;
        if (shift && /^d(?:4|6|8|10|12)$/.test(die)) return item.update({"system.dieType":"d"+Math.max(4,Math.min(12,Number(die.slice(1))+shift))});
    }

    async manageEnvironmentItem(id) {
        const item=this.actor.items.get(id);
        if (!canWrite(this) || !environmentItemTypes.has(item?.type) || this._environmentItemDialog) return;
        this._environmentItemDialog=true;
        try {
            const api=foundry.applications.api.DialogV2;
            const action=await api.wait({window:{title:"Item Actions"},
                content:"<p><strong>"+foundry.utils.escapeHTML(item.name)+"</strong></p>",
                buttons:[{action:"edit",label:"Edit"},{action:"delete",label:"Delete"},{action:"cancel",label:"Cancel",default:true}]});
            if (!canWrite(this) || this.actor.items.get(id)!==item) return;
            if (action==="edit") return appRender(item.sheet);
            if (action==="delete" && await api.confirm({window:{title:"Delete item?"},
                content:"<p>This removes the Item from this Environment only.</p>",rejectClose:false}) &&
                canWrite(this) && this.actor.items.get(id)===item) return this.actor.deleteEmbeddedDocuments("Item",[id]);
        } finally {this._environmentItemDialog=false;}
    }

    async openAdventurePages() {
        if (this.actor.type!=="adventure" || !game.user.isGM || !canWrite(this) || this._openingAdventure) return;
        this._openingAdventure=true;
        try {
            const uuid=this.actor.system.journalUuid;
            const existing=uuid ? await fromUuid(uuid) : null;
            if (existing) return appRender(existing.sheet);
            if (uuid && !await foundry.applications.api.DialogV2.confirm({window:{title:"Adventure journal missing"},
                content:"<p>Create a new private journal for the adventure? The old link will be replaced.</p>"})) return;
            if (!canWrite(this) || !game.user.isGM) return;
            const created=await createPrivateCampaignJournal(this.actor.name);
            if (!created) return;
            await this.actor.update({"system.journalUuid":created.uuid});
            return appRender(created.sheet);
        } finally {this._openingAdventure=false;}
    }
}

export class SCRPGPlanningSheet extends withChallengeSheet(PlanningSheetBase) {}
