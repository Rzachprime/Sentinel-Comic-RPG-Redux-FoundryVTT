import {LEGACY_MINION_KEYS} from "../legacy-minion-roster.js";
import {DIE_SIDES} from "../npcs/rules.js";

const minionRecords=["heroMinion","minionForm"];
const commonCombat=["power","quality","ability","mod",...minionRecords];
const sidebarPolicy={
    hero:[...commonCombat,"principles","backgrounds","powerSources","archetypes","personality"],
    villain:[...commonCombat,"villainStatus","archetypes"],
    environment:["environmentTwist",...minionRecords],
    scene:["initiativeActor"],
    minion:minionRecords
};
const sidebarTypes=new Set(Object.values(sidebarPolicy).flat());

export function permitsCharacterItemDrop(actorType,itemType) {
    // Leave unspecialized document types alone; the native document machinery
    // handles embedded ordering and any Actor types outside this old UI.
    return !sidebarTypes.has(itemType) || !Object.hasOwn(sidebarPolicy,actorType) ||
        sidebarPolicy[actorType].includes(itemType);
}

export function minionDieStep(die,direction) {
    const names=DIE_SIDES.map(side=>"d"+side);
    const at=names.indexOf(die);
    if(at<0) return null;
    return names[Math.max(0,Math.min(names.length-1,at+Math.sign(direction)))];
}

export function makeCharacterItem(actor,request,{itemLabel,minionLabel,nextMinionIndex}) {
    const {type,aux,group:groupInput,dietype}=request;
    const template={name:itemLabel,type};
    if (type==="power") return {...template,"system.aux":aux || "main"};
    if (!minionRecords.includes(type)) return template;
    const group=groupInput ? Number.parseInt(groupInput,10) : 1;
    if (type==="minionForm") return {...template,"system.group":group};
    const roster=actor.type==="minion";
    const label=roster ? actor.system.groupName?.[LEGACY_MINION_KEYS[group-1]] || minionLabel : minionLabel;
    return {...template,name:label+" "+nextMinionIndex(label),
        "system.group":group,"system.action":actor.type==="hero" ? "attack" : "all",
        ...(roster ? {"system.dieType":dietype || "d4"} : {})};
}
