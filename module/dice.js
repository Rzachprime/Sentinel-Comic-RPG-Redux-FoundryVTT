import {LEGACY_MINION_KEYS} from "./legacy-minion-roster.js";
import {sceneModsForRoll} from "./scene-mods.js";
import {borneOfConflictExtraAttacks,heroRollModifiers,needsManualPenaltyReview,spendHeroRollModifiers} from "./hero-roll-modifiers.js";
import {attackModifiers,validEffectDice} from "./combat-attack-builder.js";
import {calculatedAbilityEffects} from "./ability-automation.js";
import {formChangeAttackHint} from "./ability-effects.js";
import { basicCombatEffect, postCalculatedAbilityEffects } from "./combat-cards.js";
import { formatPostedAbility } from "./sheets/ability-text.js";
import { abilityCardPresentation, dieArtwork, rankedDiceView, taskRollInputs } from "./roll-presentation.js";
const BASIC_EFFECT = Object.freeze({
    Attack:"damage",Boost:"boost",Hinder:"hinder",Defend:"defend",Overcome:"overcome",Recover:"recover"
});
const instantEffectKinds = new Set(["damage","boost","hinder"]);
const diceTags = kind=>kind==="damage" ? "attack" : kind;
const isHinder = item=>Number(item.system.value)<0;
const isBoost = item=>Number(item.system.value)>0;

function chooseTaskModifiers(actor,pool,enabled) {
    const available=actor.items.filter(item=>item.type==="mod");
    const reference=pool ? available : actor.mod;
    const hero=actor.type==="hero";
    const manualPenalties=needsManualPenaltyReview(pool?.abilityItem);
    const resolution=hero && enabled ? heroRollModifiers(available,{manualPenalties})
        : {selected:reference ? available.filter(item=>item.system.selected) : []};
    return {available,reference,hero,manualPenalties,...resolution};
}

function taskEffectDraft({actor,pool,basicKind,kinds,ranked,faces,conditions,selection,enabled,basicEffect}) {
    if (!kinds.length || !validEffectDice(ranked)) return null;
    const immediate=instantEffectKinds.has(basicKind);
    const deferred=!immediate && ["hero","villain"].includes(actor.type) && actor.uuid && Boolean(foundry.utils?.randomID);
    const commit=deferred ? {commitId:foundry.utils.randomID(),actorUuid:actor.uuid,useModifiers:Boolean(enabled),
        manualPenalties:Boolean(selection.manualPenalties)} : {};
    const available=attackModifiers(selection.available);
    const picked=attackModifiers(selection.selected).map(mod=>mod.id);
    const modifiers=!immediate ? available : available.filter(mod=>picked.includes(mod.id));
    // Store a roll-time suggestion, not an executable rule. Authored manual or
    // invalid custom settings must not be silently replaced by text inference.
    const mode=pool?.abilityItem?.flags?.scrpg?.abilityAutomation?.mode;
    const defaults=pool?.abilityPlan?.effects ??
        (!mode || mode==="auto" ? formChangeAttackHint(pool?.abilityItem) : null);
    const effectDefaults=defaults?.map(({kind,ranks})=>({kind,ranks:[...ranks]}));
    return {kinds,ranked,rankedFaces:faces,modifiers,sceneMods:conditions,selectedModifierIds:picked,
        ...(effectDefaults?.length ? {effectDefaults} : {}),
        borneExtraAttacks:selection.hero ? borneOfConflictExtraAttacks(pool?.abilityItem,available) : null,
        ...(immediate && selection.hero && enabled ? {
            requiredModifierIds:selection.selected.filter(isHinder).map(mod=>mod.id)
        } : {}),
        attackBuilder:Boolean(pool?.abilityItem),
        label:pool?.effectLabel ?? basicEffect?.label ?? pool?.basicAction ?? "Combat effect",...commit};
}

function taskRollAdvisories(pool,selection,conditions,ranked,kinds,deferred) {
    const notes=[];
    if (conditions.length && pool?.abilityItem) {
        notes.push("Scene modifiers apply. Review their assignments in Post Effect before posting results.");
    }
    if (conditions.length && !kinds.length) {
        const adjusted=ranked[1]+conditions.reduce((total,mod)=>total+mod.value,0);
        notes.push("Mid with Scene modifiers: "+adjusted+".");
    }
    if (pool?.abilityPlan?.effects?.length && selection.selected.length) {
        notes.push(deferred ? "Modifiers will be assigned and spent through Post Effect." :
            "Modifiers were selected. Resolve this ability's effects manually.");
    }
    if (pool?.abilityItem && !pool.abilityPlan) notes.push("Resolve this ability's effects manually from its text.");
    if (selection.hero && selection.manualPenalties && selection.available.some(isHinder)) {
        notes.push("This ability mentions a penalty exception. Review which penalties apply.");
    }
    return notes.map(line=>"<p>"+line+"</p>").join("");
}

async function settleTaskRoll(message,actor,roll) {
    if (!message?.id) return;
    if (!roll.draft?.commitId) {
        try {
            if (roll.selection.hero && roll.enabled) await spendHeroRollModifiers(actor,roll.selection.selected);
            else {
                await clearUsedModifiers(actor);
                await resetPersistentSelections(actor);
            }
        } catch (error) {
            ui.notifications.warn("The roll posted, but some modifiers could not be cleared. Check the sheet before rolling again.");
        }
    }
    if (roll.automatic?.length) {
        try {await postCalculatedAbilityEffects(message,roll.automatic,roll.label ?? "Ability");}
        catch (error) {
            if (roll.draft && message.update) await message.update({"flags.scrpg.combatEffectDraft":roll.draft});
            ui.notifications.warn("The dice were rolled, but the calculated cards could not be posted. Review the original roll.");
        }
    }
}

export async function TaskCheck(actor,pool=null) {
    const enabled=game.settings.get("scrpg","mod");
    const colored=game.settings.get("scrpg","coloredDice");
    const selection=chooseTaskModifiers(actor,pool,enabled);
    if (selection.requiresChoice) {
        return ui.notifications.warn(selection.requiresChoice<0 ? "Choose one exclusive penalty before rolling." :
            "Choose only one exclusive bonus before rolling.");
    }

    const basicKind=BASIC_EFFECT[pool?.basicAction];
    const kinds=pool?.effectKinds ?? (basicKind ? [basicKind] : []);
    const actionTags=pool?.basicAction ? [pool.basicAction] : kinds.map(diceTags);
    const matching=sceneModsForRoll(actor,actionTags);
    const {formula,...display}=taskRollInputs(actor.system,pool);
    const result=await new foundry.dice.Roll(formula).evaluate();
    const dice=rankedDiceView(result.dice,colored);
    const ranked=dice.map(row=>row.total);
    const conditions=dice.length===3 ? matching : [];
    const missedHinder=enabled && actor.type!=="environment" && (!selection.hero || selection.manualPenalties)
        && hasUnusedPenalty(selection.reference);
    const automatic=pool?.abilityPlan && !conditions.length && !selection.manualPenalties
        ? calculatedAbilityEffects(pool.abilityPlan,ranked,selection.selected.length) : null;

    const modifiers=[...selection.selected,...conditions.map(({value})=>({system:{value}}))];
    const basicEffect=pool?.basicAction ? basicCombatEffect(pool.basicAction,dice,modifiers) : null;
    const draft=taskEffectDraft({actor,pool,basicKind,kinds,ranked,faces:dice.map(row=>row.faces),
        conditions,selection,enabled,basicEffect});
    const deferred=Boolean(draft?.commitId);
    const card={
        ...display,dice,type:actor.type,coloring:missedHinder ? "red" : "black",
        selectedmods:deferred ? [] : selection.selected,
        sceneMods:conditions.map(mod=>({...mod,signed:mod.value>0 ? "+"+mod.value : String(mod.value)})),
        singleAbilityDie:dice.length===1,bonus:selection.selected.some(isBoost),penalty:selection.selected.some(isHinder)
    };
    let content=await foundry.applications.handlebars.renderTemplate(chatTemplate("mainroll"),card);
    if (pool?.environmentTwist) content+=await renderEnvironmentTwist(pool.environmentTwist);
    if (pool?.abilityItem) content+=await renderAbilityCard(pool.abilityItem);
    const advisories=taskRollAdvisories(pool,selection,conditions,ranked,kinds,deferred);
    if (advisories) content+=advisories;
    const flags=draft && !automatic?.length
        ? {scrpg:{combatEffectDraft:draft,...(basicEffect ? {combatEffect:basicEffect} : {})}} : null;
    const posted=await result.toMessage({
        speaker:foundry.documents.ChatMessage.getSpeaker(pool ? {actor} : undefined),
        content,...(pool?.flavor ? {flavor:pool.flavor} : {}),...(flags ? {flags} : {})
    });
    await settleTaskRoll(posted,actor,{draft,selection,enabled,automatic,label:pool?.effectLabel});
    return posted;
}

const chatTemplate = name => "systems/scrpg/templates/chat/"+name+".hbs";
const traitRolls = new Set(["power","quality","status"]);

async function createChatCard(template,data) {
    const content=await foundry.applications.handlebars.renderTemplate(chatTemplate(template),data);
    const {ChatMessage}=foundry.documents;
    return ChatMessage.create({speaker:ChatMessage.getSpeaker(),content});
}

export async function SingleCheck(formula,rollType,rollName,actor) {
    const {Roll}=foundry.dice;
    const result=await new Roll(formula).evaluate();
    const colored=game.settings.get("scrpg","coloredDice");
    const mods=actor?.mod;
    const withMods=actor && mods && rollType!=="minion";
    const selected=withMods ? actor.items.filter(item=>item.type==="mod" && item.system.selected) : [];
    const selectedSign=predicate=>withMods
        ? mods.some(item=>item.system.selected && predicate(Number.parseInt(item.system.value,10))) : false;
    const bonus=selectedSign(value=>value>0), penalty=selectedSign(value=>value<0);
    const needsReview=traitRolls.has(rollType) && game.settings.get("scrpg","mod") && hasUnusedPenalty(mods);
    const card={
        coloring:needsReview ? "red" : "black",
        rollResult:{total:result.total,dice:result.dice,rollType,rollName,...dieArtwork(result.dice[0]?.faces,colored)},
        selectedmods:selected,bonus,penalty
    };

    // Preserve the existing one-die workflow: selected one-use mods clear for
    // an ordinary roll and persistent selections clear for all roll types.
    if (withMods) await clearUsedModifiers(actor);
    if (actor) await resetPersistentSelections(actor);
    const content=await foundry.applications.handlebars.renderTemplate(chatTemplate("minorroll"),card);
    return result.toMessage({speaker:foundry.documents.ChatMessage.getSpeaker(),content});
}

//Function for displaying an item in the chat window
async function renderAbilityCard(item) {
    const text=await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.gameText ?? "",{relativeTo:item,secrets:false});
    return foundry.applications.handlebars.renderTemplate("systems/scrpg/templates/chat/abilityroll.hbs",{
        item,abilityGameText:formatPostedAbility(item,text),...abilityCardPresentation(item.system)
    });
}

async function renderEnvironmentTwist(item) {
    const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description || "",{relativeTo:item,secrets:false});
    return foundry.applications.handlebars.renderTemplate("systems/scrpg/templates/chat/environmentTwistroll.hbs",{item,description});
}

export async function ItemRoll(item) {
    if (item?.type==="ability") {
        const {ChatMessage}=foundry.documents;
        const content=await renderAbilityCard(item);
        return ChatMessage.create({speaker:ChatMessage.getSpeaker(),content});
    }
    if (item?.type==="environmentTwist") {
        const {ChatMessage}=foundry.documents;
        const content=await renderEnvironmentTwist(item);
        return ChatMessage.create({speaker:ChatMessage.getSpeaker(),content});
    }
    if (item?.type==="minionForm") {
        const description=await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description ?? "",{
            relativeTo:item,secrets:false
        });
        return createChatCard("minionFormroll",{item,description});
    }
}

export async function RollAllMinions(actor,group=1) {
    const {Roll}=foundry.dice;
    const colored=game.settings.get("scrpg","coloredDice");
    const groupId=Number(group);
    const groupName=actor.system.groupName[LEGACY_MINION_KEYS[groupId-1]] ?? "";
    const roster=actor.items ? Array.from(actor.items).filter(item=>item.type==="heroMinion") : actor.heroMinion ?? [];
    const members=roster.filter(item=>Number(item.system.group)===groupId);
    const minions=[];
    // Keep the roster's order, including when rolls use an external dice engine.
    for (const member of members) {
        const dice=member.system.dieType;
        const result=await new Roll(dice).evaluate();
        minions.push({groupName,dice,name:member.name,rollResult:{total:result.total,dice:result.dice,...dieArtwork(result.dice[0]?.faces,colored)}});
    }
    return createChatCard("minionsroll",{minions,groupName});
}

export function OutRoll(out=null) {
    return createChatCard("outroll",{out});
}

// Foundry accepts numeric legacy flag values when loading older worlds.
const flagIsOn=value=>value==true;
const flagIsOff=value=>value==false;

function modifierIds(actor,persistent) {
    return actor.items.filter(({type,system})=>type==="mod" && system.selected && Boolean(system.persistent)===persistent)
        .map(item=>item.id ?? item._id);
}

async function clearUsedModifiers(actor) {
    const ids=modifierIds(actor,false);
    if (ids.length) await actor.deleteEmbeddedDocuments("Item",ids);
}

async function resetPersistentSelections(actor) {
    const ids=modifierIds(actor,true);
    if (ids.length) await actor.updateEmbeddedDocuments("Item",ids.map(_id=>({_id,"system.selected":false})));
}

function hasUnusedPenalty(mods) {
    let exclusiveSelected=false;
    let exclusiveOmitted=false;
    for (const {system} of mods ?? []) {
        if (!(Number.parseInt(system.value,10)<0)) continue;
        const selected=flagIsOn(system.selected);
        if (flagIsOn(system.exclusive)) {
            if (selected) exclusiveSelected=true;
            else exclusiveOmitted=true;
        } else if (!selected && flagIsOff(system.exclusive)
            && (flagIsOn(system.persistent) || flagIsOff(system.persistent))) return true;
    }
    return exclusiveOmitted && !exclusiveSelected;
}
