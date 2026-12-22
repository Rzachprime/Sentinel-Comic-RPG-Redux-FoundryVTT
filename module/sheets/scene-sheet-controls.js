import {bindSceneMods,sceneModsView,syncSceneModsToMaps} from "../scene-mods.js";
import {sceneTrackerBands,sceneTrackerSelection,sceneTrackerSettings} from "../scene-tracker.js";
import {sceneTrackerScope,setSceneTrackerMap} from "../scene-participant-status.js";
import {planningDifficulty,sceneQuickReference} from "../encounter-planning.js";
import {advanceLinkedSceneRound,readCombatSceneInitiative,sceneCombatForScene} from "../scene-combat.js";
import {createSceneInitiativeController,withSceneInitiativeWrite} from "../scene-initiative-controller.js";
import {postSceneTracker} from "../scene.js";
import {bindEncounterRoster,planningRoster} from "./SCRPGEncounterSheets.js";

const warn=error=>ui.notifications.warn(error.message ?? error);
const editable=sheet=>sheet.isEditable && sheet.actor.isOwner && sheet.actor.type==="scene";

export async function sceneSheetContext(sheet) {
    const {actor}=sheet;
    const system=actor.system;
    return {
        editable:editable(sheet),sceneTracker:sceneTrackerBands(system),
        sceneTrackerScope:sceneTrackerScope(sheet),sceneDifficulty:planningDifficulty(system.difficulty),
        sceneGuide:sceneQuickReference(system.difficulty,system.heroCount),roster:await planningRoster(actor),
        initiative:await readCombatSceneInitiative(actor,fromUuid,game.user),sceneMods:await sceneModsView(sheet),gm:game.user.isGM
    };
}

export function sceneInitiativeFor(sheet) {
    return createSceneInitiativeController(sheet.actor,{canEdit:()=>editable(sheet)});
}

export async function applySceneSheetTracker(sheet,build,{post=false}={}) {
    if (!editable(sheet)) return;
    return withSceneInitiativeWrite(sheet.actor,async()=>{
        const plan=build(sheet.actor.system);
        if (!plan) return;
        await sheet.actor.update(plan.patch);
        await sceneInitiativeFor(sheet).syncStatus(plan.zone);
        if (post) return postSceneTracker(plan.system);
    });
}

export async function updateSceneSheetMap(sheet,link) {
    const combat=sceneCombatForScene(sheet.actor);
    if (combat && (!link || globalThis.canvas?.scene?.id!==combat.scene?.id)) {
        return warn("End the linked Combat Encounter before changing the Scene Sheet's map.");
    }
    return withSceneInitiativeWrite(sheet.actor,async()=>{
        const result=await setSceneTrackerMap(sheet,link);
        if (link && result) {
            await syncSceneModsToMaps(sheet).catch(error=>warn("Map linked, but Scene Mods could not sync: "+error.message));
            if (result.added) ui.notifications.info("Added "+result.added+" Initiative entries.");
        }
    });
}

async function runSceneClick(sheet,control) {
    if (!editable(sheet)) return;
    const {color,num,type,sceneStatusMap,sceneInitiativeCommand}=control.dataset;
    if (sceneInitiativeCommand==="reset") return advanceLinkedSceneRound(sheet.actor,()=>sceneInitiativeFor(sheet).reset());
    if (sceneInitiativeCommand) return sceneInitiativeFor(sheet).use(control);
    if (sceneStatusMap) return updateSceneSheetMap(sheet,sceneStatusMap==="link");
    if (control.matches(".set-scene")) return applySceneSheetTracker(sheet,system=>sceneTrackerSelection(system,color,Number(num)),{post:true});
    if (control.matches(".scene-tracker-setting")) return applySceneSheetTracker(sheet,system=>sceneTrackerSettings(system,{preset:type}));
    if (control.matches(".scene-options")) return sheet.actor.update({"system.options":!sheet.actor.system.options});
    if (control.matches(".display-scene")) return postSceneTracker(sheet.actor.system);
}

export function bindNativeSceneSheet(sheet,root) {
    bindEncounterRoster(sheet,root);
    bindSceneMods(sheet,root);
    if (!editable(sheet)) return;
    root.addEventListener("click",event=>{
        const control=event.target.closest("[data-scene-status-map],[data-scene-initiative-command],.set-scene,.scene-tracker-setting,.scene-options,.display-scene");
        if (!control) return;
        event.preventDefault();
        void runSceneClick(sheet,control).catch(warn);
    });
    root.addEventListener("change",event=>{
        const select=event.target.closest(".update-scene");
        if (!select || !editable(sheet)) return;
        event.stopPropagation();
        const number=select.value==="" ? NaN : Number(select.value);
        void applySceneSheetTracker(sheet,system=>sceneTrackerSettings(system,{zone:select.dataset.color,number})).catch(warn);
    });
    root.addEventListener("contextmenu",event=>{
        const row=event.target.closest("[data-scene-initiative-id]");
        if (!row) return;
        event.preventDefault();
        void sceneInitiativeFor(sheet).remove(row.dataset.sceneInitiativeId,true).catch(warn);
    });
}
