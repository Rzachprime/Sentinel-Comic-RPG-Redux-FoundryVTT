import {bindCharacterEditorActions} from "./character-editor-actions.js";
import {olderModeControlPatch} from "./older-mode-controls.js";
import {makeCharacterItem,minionDieStep,permitsCharacterItemDrop} from "./character-item-actions.js";
import {characterSheetItems,enrichHeroFields,groupCharacterItems} from "./character-sheet-view.js";
import {bindSceneMods,sceneModsView,syncSceneModsToMaps} from "../scene-mods.js";
import {sceneTrackerBands,sceneTrackerSelection,sceneTrackerSettings} from "../scene-tracker.js";
import {sceneTrackerScope,setSceneTrackerMap} from "../scene-participant-status.js";
import {HERO_ROLL_PICKS,changeHeroRollPick,heroRollPicks,heroRollSlotTypes,selectedHeroRollTrait,standardHeroRollPool} from "../hero-roll-traits.js";
import {heroAddAllModifierUpdates} from "../hero-roll-modifiers.js";
import {bindPowerlessControls,isPowerlessMode,POWERLESS_NOTICE,powerlessAbilityAllowed,powerlessSelectedPower,powerlessView,preserveDefaultPowerSelection} from "../hero-powerless.js";
import {createInherentBoost} from "../inherent-boost.js";
import {bindOutTraits,heroOutView,postHeroOut,replaceHeroOut,rollHeroOut} from "../hero-out.js";
import {bindEnvironmentSheet,prepareEnvironmentView} from "./environment-sheet.js";
import { BASIC_ACTIONS } from "../npcs/rules.js";
import { planningRoster, bindEncounterRoster } from "./SCRPGEncounterSheets.js";
import { planningDifficulty, sceneQuickReference } from "../encounter-planning.js";
import { advanceLinkedSceneRound, readCombatSceneInitiative, sceneCombatForScene } from "../scene-combat.js";
import { createSceneInitiativeController, withSceneInitiativeWrite } from "../scene-initiative-controller.js";
import {parseAbilityEffects} from "../ability-effects.js";
import {abilityAutomationFingerprint,abilityAutomationPlan} from "../ability-automation.js";
import { boundAbilityPool, boundHeroFormPool, singleAbilityPool, describeAbilityBindings, prepareDroppedAbility, rebindOwnedAbility } from "../ability-bindings.js";
import { bindCombatEffectDrop, effectKindsForAbility } from "../combat-cards.js";
import * as dice from "../dice.js";
import * as status from "../status.js";
import * as scene from "../scene.js";
import { decorateAbilityText } from "./ability-text.js";
import { heroMinionItemFromDrop } from "../npcs/hero-minion-drop.js";
import { heroSidekickData, bindHeroSidekicks, linkDroppedSidekick, assignLinkedSidekickForm } from "../npcs/hero-sidekick-controls.js";
import { bindHeroCreationSheet, heroCreationWritable } from "../hero-creation-drag.js";
import { applyHeroMechanic, basicDividedPool, bindDividedControls, bindHeroAuxiliaryLink, heroAuxFormView, heroCurrentFormPool,
    validateHeroMechanicSources } from "./hero-form-controls.js";
import { bindDividedAuxFilters } from "./divided-aux-ui.js";
import {heroHealthMaximumPlan} from "../hero-health.js";
import { openHeroCreationWizard } from "./SCRPGHeroCreationWizard.js";
import { attachSummonForm, canAttachForm } from "../npcs/summon-forms.js";
import { canCreateHeroSummon, createHeroSummon } from "../npcs/hero-summon-create.js";
import { LINKABLE_MINION_TYPES, SUMMON_LINK_FLAG, normalizeSummonLinks, worldMinionId,
    addSummonLink, assignSummonAbility, removeSummonLink } from "../npcs/summon-links.js";

/**
 * An Actor sheet for hero or villain type actors.
 */

export const CharacterSheetBehavior = Base => class SCRPGCharacterBehavior extends Base {

    async _prepareCharacterContext(data) {
        data.config = CONFIG.SCRPG;
        if (this.actor.type === "scene") {
            const system=this.actor.system;
            data.editable=this.canEditSceneTracker;
            data.sceneTracker=sceneTrackerBands(system);
            data.sceneTrackerScope=sceneTrackerScope(this);
            data.sceneDifficulty=planningDifficulty(system.difficulty);
            data.sceneGuide=sceneQuickReference(system.difficulty,system.heroCount);
            data.roster=await planningRoster(this.actor);
            data.initiative=await readCombatSceneInitiative(this.actor,fromUuid,game.user);
            data.sceneMods=await sceneModsView(this);
            data.gm=game.user.isGM;
        }

        if (this.actor.type == "hero") {
            const legacyIcons = {Attack:"hand-rock",Boost:"angle-double-up",Hinder:"angle-double-down",Defend:"shield-alt",Overcome:"share"};
            data.heroBasicActions = BASIC_ACTIONS.map(name=>({name,key:name.toLowerCase(),legacyIcon:legacyIcons[name]}));
            const layout = game.settings.get("scrpg", "heroSheetLayout");
            data.heroSheetLayout = ["book", "beta", "classic"].includes(layout) ? layout : "book";
            data.heroPowerless=powerlessView(this);
            const rollTrait=slot=>{
                const item=selectedHeroRollTrait(this.actor,slot);
                return item ? {name:item.name,die:item.system.dieType} : null;
            };
            data.heroRollTraits={first:rollTrait("first"),second:rollTrait("second")};
            data.heroOut={...await heroOutView(this.actor),editable:this.isEditable && this.actor.isOwner};
            data.heroCanEditVital = this.isEditable && this.actor.isOwner;
            data.heroVital = this.actor.system.ascendingDamage
                ? Math.max(0, this.actor.system.wounds.max - this.actor.system.wounds.value)
                : this.actor.system.wounds.value;
            data.heroCollections = this._prepareHeroCollections();
            data.heroSheetStyled = data.heroSheetLayout !== "classic";
            data.canEditSummonLinks = this.isEditable && this.actor.isOwner;
            data.canCreateHeroSummon=canCreateHeroSummon(this);
            Object.assign(data,heroSidekickData(this),heroAuxFormView(this),{gm:Boolean(game.user?.isGM)});
            const linkAbilities = this.actor.items.filter(item => item.type === "ability");
            const types = { summon: "Summon", singleMinion: "Individual Minion",
                minionGroup: "Minion Group", minion: "Legacy Minion Roster" };
            data.summonLinks = normalizeSummonLinks(this.actor.getFlag("scrpg", SUMMON_LINK_FLAG)).map(link => {
                const candidate = game.actors.get(link.actorId);
                const npc = candidate?.visible && LINKABLE_MINION_TYPES.includes(candidate.type) ? candidate : null;
                const source = linkAbilities.find(item => item.id === link.abilityId);
                return { id: link.actorId, name: npc?.name ?? "Actor unavailable", img: npc?.img,
                    type: npc && types[npc.type], die: npc?.system?.dieType,
                    acceptsForm: data.canEditSummonLinks && canAttachForm(npc,game.user),
                    inactive: Boolean(npc?.system?.knockedOut || npc?.system?.dismissed),
                    openable: Boolean(npc), abilityName: source?.name, staleAbility: Boolean(link.abilityId && !source),
                    abilities: linkAbilities.map(item => ({ id: item.id, name: item.name, selected: item.id === link.abilityId }))
                };
            });
            const editor=foundry.applications.ux.TextEditor.implementation;
            Object.assign(data,await enrichHeroFields(this.actor.system,html=>editor.enrichHTML(html)));
        }

        const itemContext={
            hero:()=>this._prepareCharacterItems(data),
            villain:()=>this._prepareCharacterItems(data),
            environment:()=>this._prepareEnvironmentItems(data),
            minion:()=>this._prepareMinionItems(data)
        };
        if (Object.hasOwn(itemContext,this.actor.type)) itemContext[this.actor.type]();
        if (data.heroSheetLayout==="book") this._prepareBookCombat(data);
        if (this.actor.type==="environment") {
            const editor=foundry.applications.ux.TextEditor.implementation;
            await prepareEnvironmentView(data,this.actor,game.user,editor.enrichHTML.bind(editor));
        }
        return data;
    }

    _prepareCharacterItems(data) {
        Object.assign(data.actor,characterSheetItems(this.actor,data.items));
    }

    _prepareBookCombat(data) {
        const {actor} = data;
        const {dividedPsyche, civilianMode, poweredMode, mode, statusDie, dividedStatus} = actor.system;
        data.bookCanEdit = this.isEditable && this.actor.isOwner;
        const column = (slot, type) => ({
            slot, type, mode,
            title: type === "power" ? "SCRPG.powerquality.powers" : "SCRPG.powerquality.qualities",
            traits: actor[type].filter(item => type === "quality" || item.system.aux === mode)
        });
        data.bookTraitColumns = [
            column("power", dividedPsyche && civilianMode ? "quality" : "power"),
            column("quality", dividedPsyche && poweredMode ? "power" : "quality")
        ];
        if (data.heroPowerless?.active) {
            data.bookTraitColumns[0] = {...column("power","power"),powerlessColumn:true,
                traits:data.heroPowerless.powerRows.map(({id,name,die,selected})=>({_id:id,name,selected,system:{dieType:die}}))};
        }
        data.bookStatusDice = ["green", "yellow", "red"].map(zone => {
            const key = dividedStatus && !poweredMode ? "civilian" + zone[0].toUpperCase() + zone.slice(1) : zone;
            return {zone, label: "SCRPG.scene." + zone, rating: statusDie[key]};
        });
        const minimumRows = {green:4, yellow:3, red:2};
        data.bookAbilityBlanks = Object.fromEntries(Object.entries(minimumRows).map(([zone, size]) => [
            zone, Array.from({length: Math.max(0, size - actor.ability.filter(item => item.system.aux === zone).length)})
        ]));
    }

    _prepareEnvironmentItems(data) {
        Object.assign(data.actor,groupCharacterItems(data.items,["environmentTwist","heroMinion","minionForm"]));
    }

    _prepareMinionItems(data) {
        Object.assign(data.actor,groupCharacterItems(data.items,["heroMinion","minionForm"]));
    }

    getNextMinionIndex(_group=1,minionName=null) {
        const prefix=minionName || game.i18n.localize("SCRPG.sheet.newMinion");
        let highest=0;
        for (const item of this.actor.items) {
            if (item.type!=="heroMinion" || !item.name.startsWith(prefix)) continue;
            const suffix=Number.parseInt(item.name.slice(prefix.length),10);
            if (suffix>highest) highest=suffix;
        }
        return highest+1;
    }

    _prepareHeroCollections() {
        const {collections, collectionsUsed, collectionPages = []} = this.actor.system;
        const total = collectionPages.length + 1;
        const page = Math.max(0, Math.min(this._collectionsPage ?? 0, total - 1));
        const {names, used} = page ? collectionPages[page - 1] : {names:collections, used:collectionsUsed};
        return {
            page, total, displayPage:page + 1, previous:page > 0, next:page < total - 1,
            canEdit:this.isEditable && this.actor.isOwner,
            rows:["one","two","three","four","five","six"].map((key, index) => ({
                key, slot:index + 1, name:names?.[key] ?? "", used:used?.[key] ?? false,
                namePath:page ? null : "system.collections." + key,
                usedPath:page ? null : "system.collectionsUsed." + key
            }))
        };
    }

    _queueCollectionWrite(callback) {
        this._collectionWrites = (this._collectionWrites ?? Promise.resolve()).then(callback).catch(error => {
            ui.notifications.warn(error.message ?? String(error));
        });
        return this._collectionWrites;
    }

    _onCollectionChange(event) {
        if (!this.isEditable || !this.actor.isOwner) return;
        const input = event.currentTarget;
        const {collectionKey:key, collectionField:field} = input.dataset;
        const page = Number(input.closest("[data-collection-page]").dataset.collectionPage);
        if (!["names","used"].includes(field) || !["one","two","three","four","five","six"].includes(key)) return;
        const value = field === "used" ? input.checked : input.value;
        return this._queueCollectionWrite(() => {
            if (page === 0) {
                const path = field === "used" ? "collectionsUsed" : "collections";
                return this.actor.update({["system." + path + "." + key]:value},{render:false});
            }
            const pages = this.actor.system.collectionPages.map(row => ({names:{...row.names},used:{...row.used}}));
            if (!pages[page - 1]) return;
            pages[page - 1][field][key] = value;
            return this.actor.update({"system.collectionPages":pages},{render:false});
        });
    }

    _onCollectionPage(event) {
        event.preventDefault();
        const action = event.currentTarget.dataset.collectionNav;
        return this._queueCollectionWrite(async () => {
            const current = this._prepareHeroCollections();
            if (action === "add" && current.canEdit && !current.next) {
                if (!current.rows.every(row => row.name.trim())) {
                    ui.notifications.warn("Fill all six Collections on this page before adding another.");
                    return;
                }
                const blankPage = {
                    names:Object.fromEntries(current.rows.map(row => [row.key,""])),
                    used:Object.fromEntries(current.rows.map(row => [row.key,false]))
                };
                await this.actor.update({"system.collectionPages":[...(this.actor.system.collectionPages ?? []), blankPage]},{render:false});
                this._collectionsPage = current.page + 1;
            } else if (action === "previous" && current.previous) {
                this._collectionsPage = current.page - 1;
            } else if (action === "next" && current.next) {
                this._collectionsPage = current.page + 1;
            } else return;
            this.render(false);
        });
    }

    _onBookCostumeClick(event) {
        if (!this.isEditable || !this.actor.isOwner || event.target.closest("a,button")) return;
        const view = event.currentTarget;
        const editor = view.closest("prose-mirror.inactive");
        const button = editor?.querySelector("button.toggle:not(:disabled)");
        if (!button || editor.open || !view.ownerDocument.getSelection()?.isCollapsed) return;
        editor.addEventListener("open", () => editor.focus(), {once: true});
        // Match the native pencil toggle, without blocking links in the displayed copy.
        editor.open = true;
    }

    _closeBookDiePicker(picker, {restoreFocus = false} = {}) {
        if (!picker?.open) return;
        picker.open = false;
        if (restoreFocus) picker.querySelector("summary")?.focus();
    }

    async _updateBookStatusDie(zone, die) {
        const system = this.actor.system;
        if (system.dividedStatus || !["green", "yellow", "red"].includes(zone) || system.statusDie[zone] === die) return;
        const statusDie = {...system.statusDie, [zone]: die};
        const update = scene.sceneStatusUpdate({
            wounds: system.wounds, health: system.health, statusDie,
            dividedStatus: system.dividedStatus, civilianMode: system.civilianMode
        }, system.scene);
        delete update["system.scene"];
        return this.actor.update({[`system.statusDie.${zone}`]: die, ...update});
    }

    async _updateDividedStatusDie(key, die) {
        const system=this.actor.system;
        if (!system.dividedStatus || !["green","yellow","red","civilianGreen","civilianYellow","civilianRed"].includes(key)
            || system.statusDie[key]===die) return;
        const statusDie={...system.statusDie,[key]:die};
        const update=scene.sceneStatusUpdate({
            wounds:system.wounds,health:system.health,statusDie,
            dividedStatus:true,civilianMode:system.civilianMode
        },system.scene);
        delete update["system.scene"];
        return this.actor.update({["system.statusDie."+key]:die,...update});
    }

    async _updateBookTraitDie(id, die) {
        const item = this.actor.items.get(id);
        if (!item || !["power", "quality"].includes(item.type) || item.system.dieType === die) return;
        return item.update({"system.dieType": die});
    }

    async _onBookDieChoice(event) {
        if (this.actor.type !== "hero" || !this.isEditable || !this.actor.isOwner) return;
        const {bookDie, bookZone, bookItemId, bookStatusKey} = event.currentTarget.dataset;
        if (!Object.hasOwn(CONFIG.SCRPG.dieTypes, bookDie)) return;
        this._closeBookDiePicker(event.currentTarget.closest("details"), {restoreFocus:true});
        try {
            if (bookStatusKey) await this._updateDividedStatusDie(bookStatusKey,bookDie);
            else if (bookZone) await this._updateBookStatusDie(bookZone, bookDie);
            else if (bookItemId) await this._updateBookTraitDie(bookItemId, bookDie);
        } catch (error) {
            console.error("SCRPG | Die rating update failed", error);
            ui.notifications.error(game.i18n.localize("SCRPG.heroSheet.dieUpdateFailed"));
        }
    }

    _bindCharacterListeners(html) {
        const root=html?.[0] ?? html;
        if (!root?.querySelectorAll) return;
        const each=(selector,fn)=>root.querySelectorAll(selector).forEach(fn);
        const on=(event,selector,fn)=>each(selector,element=>element.addEventListener(event,fn));
        bindHeroSidekicks(this,html);
        if (this.actor.type==="hero") on("click","[data-create-hero-summon]",event=>{
            event.preventDefault();
            void createHeroSummon(this).catch(error=>ui.notifications.warn(error.message));
        });
        bindHeroCreationSheet(this,html,openHeroCreationWizard);
        if (this.actor.type==="hero") {
            bindDividedAuxFilters(html);
            bindDividedControls(this,html);
            bindPowerlessControls(this,html);
            bindHeroAuxiliaryLink(html);
        }
        on("change","[data-collection-field]", this._onCollectionChange.bind(this));
        on("click","[data-collection-nav]", this._onCollectionPage.bind(this));
        if (this.actor.type==="scene") {
            bindEncounterRoster(this,html);
            bindSceneMods(this,html);
            if (this.isEditable) {
                on("click","[data-scene-status-map]",event=>{
                    event.preventDefault();
                    const link=event.currentTarget.dataset.sceneStatusMap==="link";
                    void this._setSceneTrackerMap(link).catch(error=>ui.notifications.warn(error.message));
                });
                on("click","[data-scene-initiative-command]",event=>{
                    event.preventDefault();
                    void this.useSceneInitiative(event.currentTarget)
                        .catch(error=>ui.notifications.warn(error.message));
                });
                on("contextmenu","[data-scene-initiative-id]",event=>{
                    event.preventDefault();
                    const id=event.currentTarget.dataset.sceneInitiativeId;
                    void this.removeSceneParticipant(id,true).catch(error=>ui.notifications.warn(error.message));
                });
            }
        }
        each("[data-scrpg-inline-dice]",(element) =>
            decorateAbilityText(element, this.actor, this.actor.items.get(element.closest("[data-item-id]")?.dataset.itemId)));
        on("click", "[data-book-die]", this._onBookDieChoice.bind(this));
        on("click", ".scrpg-book-die-picker summary", event => {
            const own = event.currentTarget.closest("details");
            each(".scrpg-book-die-picker[open]",(picker) => {
                if (picker !== own) this._closeBookDiePicker(picker);
            });
        });
        on("focusout", ".scrpg-book-die-picker", event => {
            if (!event.currentTarget.contains(event.relatedTarget)) this._closeBookDiePicker(event.currentTarget);
        });
        on("keydown", ".scrpg-book-die-picker", event => {
            if (event.key !== "Escape" || !event.currentTarget.open) return;
            event.preventDefault();
            event.stopPropagation();
            this._closeBookDiePicker(event.currentTarget, {restoreFocus:true});
        });
        on("click", ".scrpg-book-costume prose-mirror.inactive .editor-content", this._onBookCostumeClick.bind(this));
        on("click","[data-open-summon-link]", event => {
            const id = event.currentTarget.dataset.openSummonLink;
            const listed = normalizeSummonLinks(this.actor.getFlag("scrpg", SUMMON_LINK_FLAG)).some(row => row.actorId === id);
            const npc = game.actors.get(id);
            if (listed && npc?.visible && LINKABLE_MINION_TYPES.includes(npc.type)) npc.sheet?.render(true);
        });
        if (this.isEditable && this.actor.isOwner) {
            on("click","[data-remove-summon-link]", event => {
                const id = event.currentTarget.dataset.removeSummonLink;
                void this._queueSummonLinkWrite(() => removeSummonLink(this.actor, id));
            });
            on("change","[data-summon-link-ability]", event => {
                const input = event.currentTarget;
                const id = input.dataset.summonLinkAbility;
                const value = input.value;
                void this._queueSummonLinkWrite(() => assignSummonAbility(this.actor, id, value));
            });
        }

        if (this.isEditable && this.actor.isOwner) {

            const managedItems = ".ability-item, .power-item, .quality-item, .villain-status-item, .mod-item, .environmentTwist-item, .heroMinion-item, .minionForm-item";
            on("contextmenu", managedItems, this._onManageItem.bind(this));

            bindCharacterEditorActions(this,on);

            on("click","[data-hero-effect-roll]",event => {
                void this._onCombatEffectRoll(event).catch(error=>ui.notifications.warn(error.message ?? error));
            });
            on("click","[data-hero-create-inherent-boost]",event=>{
                event.preventDefault();
                if (!this.isEditable || !this.actor.isOwner) return;
                const button=event.currentTarget;
                const item=this.actor.items.get(button.closest(".item")?.dataset.itemId);
                void createInherentBoost(this.actor,item).then(result=>{
                    if (result.reason==="powerless") ui.notifications.warn(POWERLESS_NOTICE);
                    else if (result.reason==="hasBonus") ui.notifications.info("This Ability only creates a Boost if you have no bonuses.");
                    else if (result.created) ui.notifications.info(item.name+" +"+result.amount+" added to Available Bonuses.");
                }).catch(error=>ui.notifications.warn(error.message??error));
            });
            bindCombatEffectDrop(this,html);
            const outHandlers={roll:()=>rollHeroOut(this.actor),post:()=>postHeroOut(this.actor),bind:()=>bindOutTraits(this.actor)};
            on("click","[data-hero-out-action]",event=>{
                event.preventDefault();
                const button=event.currentTarget;
                if (!this.isEditable || !this.actor.isOwner || button.disabled) return;
                const run=outHandlers[button.dataset.heroOutAction];
                if (typeof run!=="function") return;
                button.disabled=true;
                void run().catch(error=>ui.notifications.warn(error.message??error)).finally(()=>{button.disabled=false;});
            });
            on("click","[data-mod-add-all]",async event => {
                if (!this.isEditable || !this.actor.isOwner || this.actor.type !== "hero") return;
                const sign = Number(event.currentTarget.dataset.modAddAll);
                const updates = heroAddAllModifierUpdates([...this.actor.items],sign);
                if (updates.length) await this.actor.updateEmbeddedDocuments("Item",updates);
            });        }

        if (this.actor.type === "environment") bindEnvironmentSheet(this,html,dice);
    }

    _onItemCreate(event) {
        event.preventDefault();
        const translate=key=>game.i18n.localize("SCRPG.sheet."+key);
        const item=makeCharacterItem(this.actor,event.currentTarget.dataset,{
            itemLabel:translate("newItem"),minionLabel:translate("newMinion"),
            nextMinionIndex:name=>this.getNextMinionIndex(1,name)
        });
        return this.actor.createEmbeddedDocuments("Item",[item]);
    }

    async _onCombatEffectRoll(event) {
        event.preventDefault();
        if (!this.isEditable || !this.actor.isOwner || this.actor.type !== "hero") return;
        const button = event.currentTarget;
        const basicAction = button.dataset.heroEffectRoll;
        if (BASIC_ACTIONS.includes(basicAction)) {
            const pool = this._heroBasicPool();
            if (!pool) return;
            return dice.TaskCheck(this.actor,{...pool,basicAction,flavor:"Basic Action: " + basicAction});
        }
        const item = this.actor.items.get(button.closest(".item")?.dataset.itemId);
        if (item?.type!=="ability" || item.system.type !== "A") return;
        if (!powerlessAbilityAllowed(this.actor,item)) return ui.notifications.warn(POWERLESS_NOTICE);
        const fingerprint=abilityAutomationFingerprint(item);
        const plan = abilityAutomationPlan(item,parseAbilityEffects);
        const effectKinds=[...new Set([...effectKindsForAbility(item),...(plan?.effects ?? []).map(effect=>effect.kind)])];
        if (this._rollingAbility) return;
        this._rollingAbility=true;
        try {
            const form = heroCurrentFormPool(this.actor);
            let pool = plan && plan.die!=="pool" ? await singleAbilityPool(this.actor,item,plan,()=>heroCurrentFormPool(this.actor))
                : form ? await boundHeroFormPool(this.actor,item,form,plan) : await boundAbilityPool(this.actor,item,null,plan);
            if (pool && !pool.formula) pool=this._heroBasicPool();
            if (!pool || plan && !pool.abilityPlan) return;
            if (!powerlessAbilityAllowed(this.actor,item)) return ui.notifications.warn(POWERLESS_NOTICE);
            if (this.actor.items.get(item.id)!==item || abilityAutomationFingerprint(item)!==fingerprint) {
                return ui.notifications.warn("The Ability changed while you chose the dice. Try the roll again.");
            }
            return await dice.TaskCheck(this.actor,{...pool,effectKinds,effectLabel:item.name,abilityItem:item,
                flavor:foundry.utils.escapeHTML(item.name)});
        } finally { this._rollingAbility=false; }
    }

    _onRollItem(event) {
        event.preventDefault();
        const id=event.currentTarget.closest("[data-item-id]")?.dataset.itemId;
        return dice.ItemRoll(this.actor.items.get(id));
    }

    _managedItem(id) {
        if (!id || !this.isEditable || !this.actor.isOwner) return null;
        return this.actor.items.get(id) ?? null;
    }

    async _onManageItem(event) {
        if (event.type === "contextmenu" && event.target?.closest("input, textarea, select, [contenteditable]")) return;
        const id = event.currentTarget.closest(".item")?.dataset.itemId;
        const item = this._managedItem(id);
        if (!item) return;
        event.preventDefault();
        event.stopPropagation();
        if (this._itemActionsOpen) return;
        this._itemActionsOpen = true;
        try {
            const action = await foundry.applications.api.DialogV2.wait({
                window: {title:"Item Actions"},
                content: "<p><strong>" + foundry.utils.escapeHTML(item.name) + "</strong></p>",
                buttons: [
                    {action:"edit", label:"Edit", icon:"fa-solid fa-pen"},
                    ...(describeAbilityBindings(this.actor,item).length ? [{action:"rebind",label:"Rebind Traits",icon:"fa-solid fa-link"}] : []),
                    {action:"delete", label:"DeleteΓÇª", icon:"fa-solid fa-trash"},
                    {action:"cancel", label:"Cancel", type:"button", default:true}
                ]
            });
            if (action === "edit") this._openManagedItem(id);
            if (action === "rebind") await rebindOwnedAbility(this.actor,item);
            if (action === "delete") await this._confirmItemDelete(id);
        } finally { this._itemActionsOpen = false; }
    }

    _openManagedItem(id) {
        const item = this._managedItem(id);
        return item?.sheet?.render(item.sheet.isV2 ? {force:true} : true);
    }

    async _confirmItemDelete(id) {
        const item = this._managedItem(id);
        if (!item || this._itemDeleteOpen) return;
        this._itemDeleteOpen = true;
        try {
            const name = foundry.utils.escapeHTML(item.name);
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                window: {title:"Delete item?"},
                content: "<p>Remove <strong>" + name + "</strong> from this sheet? The compendium original is not changed.</p>",
                yes: {label:"Delete"}, no:{label:"Cancel"}
            });
            if (confirmed && this._managedItem(id)) return await this.actor.deleteEmbeddedDocuments("Item", [id]);
        } finally { this._itemDeleteOpen = false; }
    }

    _onItemDelete(event) {
        event.preventDefault();
        return this._confirmItemDelete(event.currentTarget.closest(".item")?.dataset.itemId);
    }

    async _removeCharacterItems(ids,label) {
        if (!ids.length || !this.isEditable || !this.actor.isOwner) return;
        const confirm=await foundry.applications.api.DialogV2.confirm({
            window:{title:"Delete"},
            content:"<p>"+label+"</p>",
            rejectClose:false
        });
        const liveIds=ids.filter(id=>this.actor.items.has(id));
        if(confirm && liveIds.length) return this.actor.deleteEmbeddedDocuments("Item",liveIds);
    }

    _onDeleteAll(event) {
        event.preventDefault();
        const type=event.currentTarget.dataset.type;
        const labels={
            mod:"Remove every Bonus and Penalty from this sheet?",
            heroMinion:"Remove every Minion from this sheet?",
            initiativeActor:"Clear the Initiative Tracker?"
        };
        if (!Object.hasOwn(labels,type)) return;
        return this._removeCharacterItems(this.actor.items.filter(item=>item.type===type).map(item=>item.id),labels[type]);
    }

    _onDeleteAllMinions(event) {
        event.preventDefault();
        const group=Number(event.currentTarget.dataset.group);
        if (!Number.isInteger(group)||group<1||group>10) return;
        const ids=this.actor.items.filter(item=>item.type==="heroMinion" && Number(item.system.group)===group).map(item=>item.id);
        return this._removeCharacterItems(ids,"Remove every Minion in this group?");
    }

    _onItemEdit(event) {
        event.preventDefault();
        return this._openManagedItem(event.currentTarget.closest(".item")?.dataset.itemId);
    }


    _onItemEditInline(event) {
        event.preventDefault();
        const control=event.currentTarget;
        const item=this._managedItem(control.closest("[data-item-id]")?.dataset.itemId);
        const field=control.dataset.field;
        if (item && (field==="name" || field?.startsWith("system."))) return item.update({[field]:control.value});
    }

    async _onSetHeroRollTrait(event, slot) {
        event.preventDefault();
        if (!this.isEditable || !this.actor.isOwner || this._heroPickPending) return;
        const picks=changeHeroRollPick(this.actor,slot,event.currentTarget.closest(".item")?.dataset.itemId);
        if (!picks) return;
        this._heroPickPending=true;
        try { return await this.actor.update({[HERO_ROLL_PICKS]:picks}); }
        finally { this._heroPickPending=false; }
    }

    _onSetPower(event) { return this._onSetHeroRollTrait(event,"first"); }
    _onSetQuality(event) { return this._onSetHeroRollTrait(event,"second"); }

    async _onSetVillainStatus(event) {
        event.preventDefault();
        const item=this.actor.items.get(event.currentTarget.closest(".item")?.dataset.itemId);
        if (item?.type!=="villainStatus" || !this.isEditable || !this.actor.isOwner) return;
        const selected=!item.system.selected;
        const patch=selected ? this.actor.items.filter(entry=>entry.type==="villainStatus") : [item];
        await this.actor.update({
            "system.thirdDie":selected ? item.system.dieType : "d4",
            "system.thirdDieName":selected ? item.name : game.i18n.localize("SCRPG.sheet.newItem")
        });
        return this.actor.updateEmbeddedDocuments("Item",patch.map(entry=>({
            _id:entry.id,"system.selected":selected && entry.id===item.id
        })));
    }

    _stepMinionDie(event,direction) {
        event.preventDefault();
        const item=this.actor.items.get(event.currentTarget.closest(".item")?.dataset.itemId);
        if (item?.type!=="heroMinion") return;
        const die=minionDieStep(item.system.dieType,direction);
        if(die && die!==item.system.dieType) return item.update({"system.dieType":die});
    }

    _onDowngradeMinion(event) {return this._stepMinionDie(event,-1);}
    _onUpgradeMinion(event) {return this._stepMinionDie(event,1);}

    _heroBasicPool() {
        const divided=basicDividedPool(this.actor);
        if (!divided || divided.formula) return divided;
        const pool=standardHeroRollPool(this.actor);
        if (!pool) ui.notifications.warn("Choose two available traits and set the Status die before rolling.");
        return pool;
    }

    _onMakeRoll(event) {
        event.preventDefault();
        if (this.actor.type!=="hero") return dice.TaskCheck(this.actor);
        const pool=this._heroBasicPool();
        if (pool) return dice.TaskCheck(this.actor,pool);
    }

    _rollHeroTrait(slot) {
        const type=heroRollSlotTypes(this.actor)[slot];
        const item=selectedHeroRollTrait(this.actor,slot);
        if (!item) return ui.notifications.warn("Choose an available "+type+" before rolling.");
        return dice.SingleCheck(item.system.dieType,type,item.name,this.actor);
    }

    _onRollPower(event) {
        event.preventDefault();
        if (isPowerlessMode(this.actor)) {
            const power=powerlessSelectedPower(this.actor);
            if (!power) return ui.notifications.warn("Choose a configured Powerless Mode Power before rolling.");
            return dice.SingleCheck(power.die,"power",power.name,this.actor);
        }
        return this._rollHeroTrait("first");
    }

    _onRollQuality(event) {
        event.preventDefault();
        return this._rollHeroTrait("second");
    }

    _onRollStatus(event) {
        event.preventDefault();
        const {thirdDie,thirdDieName}=this.actor.system;
        return dice.SingleCheck(thirdDie,"status",thirdDieName,this.actor);
    }

    _onRollMinion(event) {
        event.preventDefault();
        const item=this.actor.items.get(event.currentTarget.closest(".item")?.dataset.itemId);
        if(item?.type==="heroMinion") return dice.SingleCheck(item.system.dieType,"minion",item.name,this.actor);
    }

    _onRollAllMinions(event) {
        event.preventDefault();
        let element = event.currentTarget;
        let actor = this.actor;

        return dice.RollAllMinions(actor, element.dataset.group);
    }

    _onHeroDamageMode(event) {
        event.preventDefault();
        return this.actor.update({"system.ascendingDamage": !this.actor.system.ascendingDamage});
    }

    _onMaxUpdate(event) {
        event.preventDefault();
        const input = event.currentTarget;
        const {wounds}=this.actor.system;
        const max=this._readHeroVital(input,wounds.max);
        if (max===null || max===wounds.max) return;
        const {updates,hasRange}=heroHealthMaximumPlan(this.actor.system,max);
        if (max>0 && !hasRange) ui.notifications.warn("No built-in Hero health ranges for this maximum. Existing thresholds were kept.");
        return this.actor.update(updates);
    }

    _readHeroVital(input, previous) {
        const value = Number(input.value);
        if (String(input.value).trim() && Number.isSafeInteger(value) && value >= 0) return value;
        input.value = previous;
        ui.notifications.warn("Enter a nonnegative whole number.");
        return null;
    }

    _writeHeroHealth(value, updates = {}, health = this.actor.system.health) {
        const system = this.actor.system;
        return this.actor.update({
            ...updates, "system.wounds.value":value,
            ...scene.sceneStatusUpdate({...system, wounds:{...system.wounds, value}, health}, system.scene)
        });
    }

    _onHealthUpdate(event) {
        event.preventDefault();
        const {wounds, ascendingDamage} = this.actor.system;
        const amount = this._readHeroVital(event.currentTarget, ascendingDamage ? wounds.max - wounds.value : wounds.value);
        if (amount === null) return;
        const value = ascendingDamage ? Math.max(0, wounds.max - amount) : Math.min(wounds.max, amount);
        return this._writeHeroHealth(value);
    }

    _onStatusDieUpdate(event) {
        event.preventDefault();
        const {scene,wounds}=this.actor.system;
        return status.HealthUpdate(scene,wounds.value,this.actor);
    }

    _onSceneUpdate(event) {
        event.preventDefault();
        return status.HealthUpdate(event.currentTarget.value,this.actor.system.wounds.value,this.actor);
    }

    _onAddAbility(event) {
        event.preventDefault();
        const {type,aux}=event.currentTarget.dataset;
        const authoredHero=this.actor.type==="hero" && type==="ability";
        return this.actor.createEmbeddedDocuments("Item",[{
            name:game.i18n.localize("SCRPG.sheet.newItem"),type,"system.aux":aux || "green",
            ...(authoredHero ? {flags:{scrpg:{custom:true}}} : {})
        }]);
    }

    _toggleModePanel(event,key) {
        event.preventDefault();
        return this.actor.update({["system.modeDisplayed."+key]:!this.actor.system.modeDisplayed[key]});
    }

    _onShowGreen1(event) {return this._toggleModePanel(event,"green1");}
    _onShowGreen2(event) {return this._toggleModePanel(event,"green2");}
    _onShowYellow1(event) {return this._toggleModePanel(event,"yellow1");}
    _onShowYellow2(event) {return this._toggleModePanel(event,"yellow2");}
    _onShowRed1(event) {return this._toggleModePanel(event,"red1");}

    // Keep the Quality across ordinary mode changes, and retain the existing
    // Default Mode Power when moving into or out of Powerless Mode.
    _heroModePickPatch(next) {
        if (this.actor.system.mode===next || preserveDefaultPowerSelection(this.actor,next)) return {};
        return {[HERO_ROLL_PICKS]:{...heroRollPicks(this.actor),first:""}};
    }

    _onSetMode(event) {
        event.preventDefault();
        const next=event.currentTarget.dataset.aux;
        return this.actor.update({"system.mode":next,...this._heroModePickPatch(next)});
    }

    _onChangeMode(event) {
        const patch=this._heroModePickPatch(event.target.value);
        if (Object.keys(patch).length) return this.actor.update(patch);
    }

    _applyOlderModeControl(key) {
        const patch=olderModeControlPatch(this.actor.system,key);
        if(patch) return this.actor.update(patch);
    }

    _onSetModular() {return this._applyOlderModeControl("modular");}
    _onSetPowerless() {return this._applyOlderModeControl("powerless");}
    _onSetFormChanger() {return this._applyOlderModeControl("formchanger");}

    _onSetDivided() {
        const {divided,thirdDieName}=this.actor.system;
        if (!divided) return this.actor.update({"system.modular":false,"system.mode":"main","system.poweredMode":true});
        const die=status.legacyDividedDie(this.actor.system,thirdDieName);
        return this.actor.update({
            "system.mode":"main","system.poweredMode":false,"system.civilianMode":false,
            "system.dividedStatus":false,"system.dividedPsyche":false,"system.thirdDie":die
        });
    }

    _switchLegacyIdentity(current,other) {
        const system=this.actor.system;
        const die=status.legacyDividedDie(system,system.thirdDieName);
        return this.actor.update({
            ["system."+other]:Boolean(system[current]),"system.thirdDie":die,
            [HERO_ROLL_PICKS]:{first:"",second:""}
        });
    }

    _onSetPowered() {return this._switchLegacyIdentity("poweredMode","civilianMode");}
    _onSetCivilian() {return this._switchLegacyIdentity("civilianMode","poweredMode");}

    _onShowMain(event) {return this._toggleModePanel(event,"main");}

    async _onCreateMod(event) {
        event.preventDefault();
        if (!this.isEditable || !this.actor.isOwner) return;
        const control=event.currentTarget;
        const field=this.getInputBoxViaDOM(event);
        if (!field) return;
        const label=field.value;
        field.blur();
        const {persistent,exclusive}=this.actor.system;
        const result=await this.actor.createEmbeddedDocuments("Item",[{
            name:label || game.i18n.localize("SCRPG.sheet.newItem"),type:control.dataset.type,
            "system.named":Boolean(label),"system.value":control.dataset.value || "+1",
            "system.persistent":persistent,"system.exclusive":exclusive
        }]);
        await this.actor.update({"system.persistent":false,"system.exclusive":false,"system.modName":""});
        return result;
    }

    getInputBoxViaDOM(event) {
        return (event.currentTarget ?? event.target)?.closest(".mod-create-td")?.querySelector('[name="system.modName"]');
    }

    _onModSelect(event) {
        event.preventDefault();
        const mod=this._managedItem(event.currentTarget.closest("[data-item-id]")?.dataset.itemId);
        if (mod?.type!=="mod") return;
        const selected=!mod.system.selected;
        const patch=entry=>({_id:entry.id,"system.selected":entry.id===mod.id && selected});
        const sameSign=entry=>Math.sign(Number(entry.system.value))===Math.sign(Number(mod.system.value));
        const deselect=entry=>entry.id!==mod.id && entry.type==="mod" && entry.system.exclusive &&
            entry.system.selected && sameSign(entry);
        const changes=selected && mod.system.exclusive ? [mod,...this.actor.items.filter(deselect)] : [mod];
        return this.actor.updateEmbeddedDocuments("Item",changes.map(patch));
    }

    _onCreateTwist(event) {
        event.preventDefault();
        const {type,aux}=event.currentTarget.dataset;
        return this.actor.createEmbeddedDocuments("Item",[{
            name:game.i18n.localize("SCRPG.sheet.newItem"),type,"system.type":aux || "greenminor"
        }]);
    }

    _adjustHeroVital(event, direction) {
        event.preventDefault();
        const {wounds, ascendingDamage} = this.actor.system;
        const health = Math.max(0, Math.min(wounds.max, wounds.value + direction * (ascendingDamage ? -1 : 1)));
        if (health !== wounds.value) return this._writeHeroHealth(health);
    }

    _onIncreaseHealth(event) { return this._adjustHeroVital(event, 1); }
    _onDecreaseHealth(event) { return this._adjustHeroVital(event, -1); }

    _queueSummonLinkWrite(callback) {
        const pending = (this._summonLinkWrites ?? Promise.resolve()).then(callback);
        this._summonLinkWrites = pending.catch(error => {
            ui.notifications.warn(error.message ?? String(error));
            return false;
        });
        return this._summonLinkWrites;
    }

    async _onDropActor(event, source) {
        const data=source?.documentName==="Actor" ? {type:"Actor",uuid:source.uuid} : source;
        if (this.actor.type==="scene" && event.target?.closest?.("[data-scene-initiative-drop]")) {
            try { return await this.addSceneParticipant(data?.uuid); }
            catch (error) { ui.notifications.warn(error.message); return false; }
        }
        const summonTarget = event.target?.closest?.("[data-summon-link-drop]");
        const minionTarget = event.target?.closest?.("[data-hero-minion-drop]");
        if (this.actor.type === "hero" && event.target?.closest?.("[data-hero-sidekick-drop]")) {
            return linkDroppedSidekick(this,data);
        }
        if (this.actor.type !== "hero" || (!summonTarget && !minionTarget)) return super._onDropActor(event, source);
        if (!this.isEditable || !this.actor.isOwner) return false;
        const match = typeof data?.uuid === "string" && /^Actor\.([a-zA-Z0-9]{16})$/.exec(data.uuid);
        const sourceActor = match ? game.actors.get(match[1]) : null;
        if (minionTarget) {
            if (!game.user.isGM) return ui.notifications.warn("Ask the GM to grant an Individual Minion. Create permanent Sidekicks from this page.");
            return this._copyDroppedMinion(data, sourceActor);
        }
        const id = worldMinionId(data, sourceActor);
        if (!id) {
            ui.notifications.warn("Drop a world Summon or Minion actor here. Import compendium actors first.");
            return false;
        }
        return this._queueSummonLinkWrite(() => addSummonLink(this.actor, id));
    }

    async _copyDroppedMinion(data, source) {
        try {
            const entry = heroMinionItemFromDrop(data, source);
            if (!entry) throw new Error("Drop an Individual Minion from the Actors directory. Import compendium actors first.");
            return await this.actor.createEmbeddedDocuments("Item", [entry]);
        } catch (error) {
            ui.notifications.warn(error.message ?? String(error));
            return false;
        }
    }

    async _assignDroppedMinionForm(row, form) {
        if (!this.isEditable || !this.actor.isOwner || this.actor.type !== "hero" || form?.type !== "minionForm") return false;
        const target = this.actor.items.get(row?.dataset.itemId);
        const name = String(form.name ?? "").trim();
        if (target?.type !== "heroMinion" || !name || name === "N/A") return false;
        const forms = this.actor.items.filter(item => item.type === "minionForm" && item.name === name);
        if (forms.length > 1) {
            ui.notifications.warn("More than one Minion Form has this name. Rename the forms so the roster can tell them apart.");
            return false;
        }
        if (forms.length && forms[0].uuid !== form.uuid && forms[0].getFlag?.("scrpg","minionFormSource") !== form.uuid) {
            ui.notifications.warn("This Hero already has a different Minion Form with that name.");
            return false;
        }
        if (!forms.length) {
            const data = form.toObject();
            delete data._id;
            data.flags = {...data.flags, scrpg:{...data.flags?.scrpg,minionFormSource:form.uuid}};
            await this.actor.createEmbeddedDocuments("Item",[data]);
        }
        return target.update({"system.form":name});
    }

    async _assignLinkedSummonForm(row, item) {
        if (!this.isEditable || !this.actor.isOwner || this.actor.type !== "hero") return false;
        const id = row.dataset.linkedSummonFormTarget;
        if (!normalizeSummonLinks(this.actor.getFlag("scrpg",SUMMON_LINK_FLAG)).some(link => link.actorId === id)) return false;
        try {
            const result = await attachSummonForm(game.actors.get(id),item,game.user);
            if (!result) ui.notifications.warn("Only an editable world Summon accepts a linked Minion Form.");
            else ui.notifications.info("Minion Form is available on the linked Summon sheet.");
            return result;
        } catch (error) {
            ui.notifications.warn(error.message ?? String(error));
            return false;
        }
    }

    async _onDropItem(event, source) {
        if (!this.actor.isOwner) return false;
        const item = source?.documentName==="Item" ? source : await Item.implementation.fromDropData(source);
        if (!item) return false;
        let itemData = item.toObject();
        if (this.actor.type === "hero" && ["villain", "lieutenant"].includes(itemData.flags?.scrpg?.audience)) return false;
        if (this.actor.type === "villain" && itemData.flags?.scrpg?.audience === "hero") return false;

        if (!this.isValidDropItem(this.actor.type, itemData.type))
        {
            return false;
        }

        if (this.actor.type==="hero" && itemData.type==="ability" && event.target?.closest?.("[data-hero-out-drop]")) {
            if (!this.isEditable || item.testUserPermission?.(game.user,"OBSERVER")===false) return false;
            return replaceHeroOut(this.actor,itemData.system?.gameText);
        }
        const formTarget = this.actor.type === "hero" && itemData.type === "minionForm"
            ? event.target?.closest?.("[data-minion-form-target]") : null;
        if (formTarget) return this._assignDroppedMinionForm(formTarget,item);
        const sidekickRow = this.actor.type === "hero" && itemData.type === "minionForm"
            ? event.target?.closest?.("[data-linked-sidekick-form-target]") : null;
        if (sidekickRow) return assignLinkedSidekickForm(this,sidekickRow.dataset.linkedSidekickFormTarget,item);
        const linkedRow = this.actor.type === "hero" && itemData.type === "minionForm"
            ? event.target?.closest?.("[data-linked-summon-form-target]") : null;
        if (linkedRow) return this._assignLinkedSummonForm(linkedRow,item);

        if (this.actor.type === "hero" && ["backgrounds","powerSources","archetypes","personality"].includes(itemData.type)) {
            if (!heroCreationWritable(this) || item.testUserPermission?.(game.user,"OBSERVER")===false) return false;
            const initialTab=itemData.type==="personality" ? "personalities" : itemData.type;
            await openHeroCreationWizard(this.actor,{source:item,initialTab});
            return false;
        }

        const {type,name}=itemData;
        if (type==="principles") {
            const targets=["First","Second"].filter(slot=>this.checkDropTarget(event,"Droppable"+slot+"Principle"));
            const patch={};
            for (const slot of targets) {
                const key="system."+slot.toLowerCase()+"Principle.";
                patch[key+"name"]=name;
                for (const field of ["roleplaying","minorTwist","majorTwist"]) patch[key+field]=item.system[field];
            }
            if (targets.length) await this.actor.update(patch);
            return false;
        }
        const legacyNames={backgrounds:"background",powerSources:"powerSource",archetypes:"archetype",personality:"personality"};
        if (Object.hasOwn(legacyNames,type)) {
            const patch={["system."+legacyNames[type]]:name};
            if (type==="personality") {
                patch["system.out"]=item.system.out;
                for (const zone of ["green","yellow","red"]) patch["system.statusDie."+zone]=item.system.statusDie[zone];
            }
            await this.actor.update(patch);
            return false;
        }

        // Handle item sorting within the same Actor
        if (this.actor.uuid === item.parent?.uuid) return this._sortCharacterItem(event,item,itemData);

        let dividedMechanic;
        // Store bindings only on the new owned copy, never on the dropped source.
        if (this.actor.type === "hero" && itemData.type === "ability") {
            try { dividedMechanic = validateHeroMechanicSources(this.actor,[itemData]); }
            catch (error) { ui.notifications.warn(error.message); return false; }
            itemData = await prepareDroppedAbility(this.actor,itemData);
            if (!itemData) return false;
        }
        // Create the owned item
        delete itemData._id;
        const created = await this._createCharacterItem(event,itemData);
        if (dividedMechanic && created?.length) await applyHeroMechanic(this.actor,dividedMechanic);
        return created;
    }

    _sortCharacterItem(event,item,itemData) {
        return this._onSortItem(event,itemData);
    }

    _createCharacterItem(event,itemData) {
        return this._onDropItemCreate(itemData,event);
    }

    isValidDropItem(actorType,itemType) {return permitsCharacterItemDrop(actorType,itemType);}

    checkDropTarget(event,target) {
        return Boolean(event.target?.closest?.("."+target));
    }

    get canEditSceneTracker() {
        return this.isEditable && this.actor.isOwner && this.actor.type==="scene";
    }

    async _applySceneTracker(build,{post=false}={}) {
        if (!this.canEditSceneTracker) return;
        try {
            return await withSceneInitiativeWrite(this.actor,async()=>{
                const plan=build(this.actor.system);
                if (!plan) return;
                await this.actor.update(plan.patch);
                await this.sceneInitiative.syncStatus(plan.zone);
                if (post) return scene.postSceneTracker(plan.system);
            });
        } catch (error) { ui.notifications.warn(error.message ?? error); }
    }

    async _setSceneTrackerMap(link) {
        const combat=sceneCombatForScene(this.actor);
        if (combat && (!link || globalThis.canvas?.scene?.id!==combat.scene?.id)) {
            return ui.notifications.warn("End the linked Combat Encounter before changing the Scene Sheet’s map.");
        }
        return withSceneInitiativeWrite(this.actor,async()=>{
            const result=await setSceneTrackerMap(this,link);
            if (link && result) {
                await syncSceneModsToMaps(this).catch(error=>ui.notifications.warn("Map linked, but Scene Mods could not sync: "+error.message));
                if (result.added) ui.notifications.info("Added "+result.added+" Initiative entries.");
            }
        });
    }

    _onSetScene(event) {
        event.preventDefault();
        const {color,num}=event.currentTarget.dataset;
        return this._applySceneTracker(system=>sceneTrackerSelection(system,color,Number(num)),{post:true});
    }

    _onUpdateScene(event) {
        event.preventDefault();
        const select=event.currentTarget;
        const number=select.value==="" ? NaN : Number(select.value);
        return this._applySceneTracker(system=>sceneTrackerSettings(system,{zone:select.dataset.color,number}));
    }

    _onSceneTrackerSetting(event) {
        event.preventDefault();
        const preset=event.currentTarget.dataset.type;
        return this._applySceneTracker(system=>sceneTrackerSettings(system,{preset}));
    }

    get canEditSceneInitiative() {
        return this.isEditable && this.actor.isOwner && this.actor.type==="scene";
    }

    get sceneInitiative() {
        return createSceneInitiativeController(this.actor,{canEdit:()=>this.canEditSceneInitiative});
    }

    async useSceneInitiative(control) {
        if (control.dataset.sceneInitiativeCommand==="reset") return this.resetSceneInitiative();
        return this.sceneInitiative.use(control);
    }
    addSceneParticipant(uuid) { return this.sceneInitiative.add(uuid); }
    setSceneParticipantActed(id,acted) { return this.sceneInitiative.setActed(id,acted); }
    removeSceneParticipant(id,confirm=false) { return this.sceneInitiative.remove(id,confirm); }
    resetSceneInitiative() {
        if (!this.canEditSceneInitiative) return;
        return advanceLinkedSceneRound(this.actor,()=>this.sceneInitiative.reset());
    }
    handoffSceneTurn(id) { return this.sceneInitiative.handoff(id); }

    _onSceneOptions() {
        if (this.canEditSceneTracker) return this.actor.update({"system.options":!this.actor.system.options});
    }

    _onDisplayScene() {
        if (this.canEditSceneTracker) return scene.postSceneTracker(this.actor.system);
    }
};
