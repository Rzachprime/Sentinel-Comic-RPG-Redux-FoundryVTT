export const AUTO_DEFEATED_SETTING="autoDefeatedInitiative";
export const MANUAL_DEFEATED_FLAG="initiativeDefeated";

export const automaticDefeatedEnabled=session=>session?.settings?.get?.("scrpg",AUTO_DEFEATED_SETTING)===true;
export const manuallyDefeated=item=>item?.flags?.scrpg?.[MANUAL_DEFEATED_FLAG]===true;
const saveBasedTypes=new Set(["singleMinion","lieutenant","summon","sidekick"]);
const healthTypes=new Set(["hero","villain"]);
export const supportsAutomaticDefeat=actor=>healthTypes.has(actor?.type) || saveBasedTypes.has(actor?.type);

/** This reads committed Actor data, not pending damage or the tracker clock. */
export function actorIsDefeated(actor) {
    const system=actor?.system ?? {};
    if (saveBasedTypes.has(actor?.type)) return system.knockedOut===true;
    if (!healthTypes.has(actor?.type)) return false;
    // Ascending Damage is just the display (max minus remaining).
    const {max,value}=system.wounds ?? {};
    return Number.isFinite(max) && max>0 && Number.isFinite(value) && value<=0;
}

export const participantIsDefeated=(entry,actor,auto=false)=>
    manuallyDefeated(entry) || (auto && actorIsDefeated(actor));

export function changesDefeatedInputs(changes) {
    const paths=Object.keys(changes ?? {});
    return paths.some(path=>path==="system.wounds" || path.startsWith("system.wounds.") || path==="system.knockedOut") ||
        (!!changes?.system && ["wounds","knockedOut"].some(key=>Object.hasOwn(changes.system,key)));
}
