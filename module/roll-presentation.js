import { DIE_SIDES } from "./npcs/rules.js";

export function dieArtwork(faces,colored) {
    if (!DIE_SIDES.includes(faces)) return {};
    const die="d"+faces;
    return {img:"icons/svg/"+die+"-grey.svg",...(colored ? {imgClass:die} : {})};
}

// The presentation order is separate from the Roll's own dice. In particular,
// equal totals are stable by rating and a one-die ability has a Result, not Max.
export function rankedDiceView(dice,colored) {
    const sorted=Array.from(dice).sort((left,right)=>right.total-left.total || right.faces-left.faces);
    return sorted.map(({total,faces},index)=>({
        total,faces,...dieArtwork(faces,colored),
        dicePosition:sorted.length===1 ? "Result" : ["Max","Mid","Min"][index]
    }));
}

const ordinals=["first","second","third"];
export function taskRollInputs(system,override) {
    return {
        formula:override?.formula ?? "{"+ordinals.map(slot=>system[slot+"Die"]).join(",")+"}",
        names:override?.names ?? ordinals.map(slot=>system[slot+"DieName"]),
        poweredMode:system.poweredMode,
        civilianMode:system.civilianMode
    };
}

// Keep the familiar glyphs on new versions of the archived paper cards.
const abilityGlyphs={
    attack:"fa-hand-rock", defend:"fa-shield-alt", overcome:"fa-share",
    hinder:"fa-angle-double-down", boost:"fa-angle-double-up", recover:"fa-plus-square"
};

export function abilityCardPresentation(system) {
    const prefix="SCRPG.abilitytypes.";
    const abilityKind=["A","I","R"].includes(system.type) ? prefix+system.type+".tooltip" : null;
    const abilityActions=Object.entries(abilityGlyphs).filter(([id])=>system.icon?.[id]===true)
        .map(([id,glyph])=>({label:prefix+id,glyph}));
    return {abilityKind,abilityActions};
}
