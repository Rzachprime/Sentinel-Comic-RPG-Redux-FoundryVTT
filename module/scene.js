import {SCENE_ZONES,sceneTrackerBands} from "./scene-tracker.js";

const field = (zone,key)=>"system."+zone+"Space."+key;
const trackerTemplate="systems/scrpg/templates/chat/scenestatus.hbs";

export function SceneReset(scene) {
    return scene.update(Object.fromEntries(SCENE_ZONES.map(zone=>[field(zone,"current"),0])));
}

function personalZone({wounds,health}) {
    if (wounds.value<=health.redHigh) return "red";
    if (wounds.value<=health.yellowHigh) return "yellow";
    return "green";
}

// Personal Health and the scene impose independent minimum levels of danger.
export function sceneStatusUpdate(system,zone) {
    const personal=personalZone(system);
    const status=SCENE_ZONES.slice(SCENE_ZONES.indexOf(personal)).includes(zone) ? zone : personal;
    const useCivilianDie=system.dividedStatus && system.civilianMode;
    const dieKey=useCivilianDie ? "civilian"+status[0].toUpperCase()+status.slice(1) : status;
    return {"system.scene":zone,"system.thirdDieName":status,"system.thirdDie":system.statusDie[dieKey]};
}

export async function applySceneStatus(zone) {
    if (!SCENE_ZONES.includes(zone)) return;
    for (const hero of game.actors) {
        if (hero.type==="hero" && hero.isOwner) await hero.update(sceneStatusUpdate(hero.system,zone));
    }
}

// Stable exports for already imported or pinned macros and custom scripts.
export const SetGreen=()=>applySceneStatus("green");
export const SetYellow=()=>applySceneStatus("yellow");
export const SetRed=()=>applySceneStatus("red");

export function SceneStatus(...legacyCounts) {
    const tracker=Object.fromEntries(SCENE_ZONES.map((zone,index)=>{
        const current=legacyCounts[index] ?? 0;
        const remaining=legacyCounts[index+SCENE_ZONES.length] ?? 0;
        return [zone+"Space",{current,setting:Number(current)+Number(remaining)}];
    }));
    return postSceneTracker(tracker);
}

export async function postSceneTracker(system) {
    const {ChatMessage}=foundry.documents;
    const content=await foundry.applications.handlebars.renderTemplate(trackerTemplate,{bands:sceneTrackerBands(system)});
    return ChatMessage.create({speaker:ChatMessage.getSpeaker(),content});
}
