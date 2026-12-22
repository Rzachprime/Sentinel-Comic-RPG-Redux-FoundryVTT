import {normalizeSearch} from "./compendium-browser-index.js";

/** Eligible starting Health traits are taken from the Hero's sheet, not granted from a pack. */
export function startingHealthTraits(actor) {
    const core={power:new Set(["agility","speed","strength","vitality"]),
        quality:new Set(["alertness","conviction","creativity","investigation","self discipline"])};
    return Array.from(actor?.items ?? []).filter(item=>{
        if (!Object.hasOwn(core,item.type) || (item.type==="power" && item.system?.aux && item.system.aux!=="main")) return false;
        const category=normalizeSearch(item.flags?.scrpg?.category ?? "").replace(/ (?:powers?|qualit(?:y|ies))$/,"");
        if (category) return category===(item.type==="power" ? "athletic" : "mental");
        return core[item.type].has(normalizeSearch(item.name));
    }).flatMap(item=>{
        const die=item.system?.dieType;
        return typeof item.id==="string" && validDie(die) ? [{id:item.id,name:item.name,die}] : [];
    }).sort((a,b)=>Number(b.die.slice(1))-Number(a.die.slice(1)) || a.name.localeCompare(b.name));
}

function validDie(die) {
    return typeof die==="string" && /^d(?:4|6|8|10|12)$/.test(die);
}

export function fixedStartingHealth(red,trait) {
    if (!validDie(red) || !validDie(trait)) return null;
    return 8+Number(red.slice(1))+Number(trait.slice(1))+4;
}

/** Core Supernatural grants a separate d10, outside the incoming Background assignments. */
export function sourceExtraPowerDie(profile) {
    return profile?.type==="powerSources" && profile.sourceKey==="core rulebook" &&
        profile.page===65 && normalizeSearch(profile.name)==="supernatural" && String(profile.eligibility ?? "").trim() &&
        normalizeSearch(profile.eligibility)!=="varies" ? "d10" : null;
}

export function sourceExtraPowerChoices(rows) {
    return (rows ?? []).filter(row=>!row.suggested && Boolean(row.category && row.uuid));
}

export function manualExtraPowerName(raw, rows) {
    const name=String(raw ?? "").trim();
    if (!name || name.length>180 || /[\u0000-\u001f\u007f]/u.test(name) || !normalizeSearch(name)) return null;
    return (rows ?? []).some(row=>row.suggested && normalizeSearch(row.name)===normalizeSearch(name)) ? null : name;
}
