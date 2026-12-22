import {sceneStatusUpdate} from "./scene.js";

const zones = new Set(["green", "yellow", "red"]);

// Older callers can supply boolean-like numeric fields instead of typed flags.
function storedFlag(value) {
    if (!["boolean", "number", "string"].includes(typeof value)) return null;
    const flag = Number(value);
    return flag === 0 ? false : flag === 1 ? true : null;
}

// Recalculate just the die and its displayed zone. The originating sheet
// control persists the Health or Scene field independently of this helper.
export function HealthUpdate(scene = null, health = null, actor = null) {
    const system = actor.system;
    const patch = sceneStatusUpdate({
        wounds: {value: health},
        health: system.health,
        statusDie: system.statusDie,
        dividedStatus: storedFlag(system.dividedStatus),
        civilianMode: storedFlag(system.civilianMode)
    }, String(scene ?? ""));
    delete patch["system.scene"];
    actor.update(patch);
}

// The legacy sheet calls this while transitioning from its current identity.
// Use the other identity's die for the supplied effective zone without
// changing the zone itself, including the ordinary Red fallback.
export function legacyDividedDie(system,status) {

    const zone = String(status ?? "");
    const wasCivilian = storedFlag(system.civilianMode);
    let key = "red";
    if (zones.has(zone) && wasCivilian !== null) {
        key = wasCivilian ? zone : "civilian" + zone[0].toUpperCase() + zone.slice(1);
    }
    return system.statusDie[key];
}

export function DividedHealthChange(status = null, actor = null) {
    return actor.update({"system.thirdDie":legacyDividedDie(actor.system,status)});
}
