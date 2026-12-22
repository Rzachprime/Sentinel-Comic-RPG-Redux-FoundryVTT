import {sceneStatusUpdate} from "./scene.js";
const ranges = Object.freeze({
    40: [30, 29, 15, 14],
    39: [30, 29, 15, 14],
    38: [29, 28, 14, 13],
    37: [29, 28, 14, 13],
    36: [28, 27, 14, 13],
    35: [27, 26, 13, 12],
    34: [26, 25, 13, 12],
    33: [26, 25, 13, 12],
    32: [25, 24, 12, 11],
    31: [24, 23, 12, 11],
    30: [23, 22, 12, 11],
    29: [23, 22, 11, 10],
    28: [22, 21, 11, 10],
    27: [21, 20, 11, 10],
    26: [21, 20, 10, 9],
    25: [20, 19, 10, 9],
    24: [19, 18, 10, 9],
    23: [19, 18, 9, 8],
    22: [18, 17, 9, 8],
    21: [17, 16, 9, 8],
    20: [16, 15, 8, 7],
    19: [15, 14, 8, 7],
    18: [15, 14, 8, 7],
    17: [14, 13, 7, 6]
});

/** Shared sheet/wizard plan; Health is stored as remaining wounds.value even in Ascending Damage. */
export function heroHealthMaximumPlan(system,max) {
    const {wounds,health}=system;
    const range=ranges[max];
    const keys=["greenLow","yellowHigh","yellowLow","redHigh"];
    const thresholds=range ? {...health,...Object.fromEntries(keys.map((key,i)=>[key,range[i]]))} : health;
    const value=wounds.max===0 ? max : Math.min(max,wounds.value);
    const updates={"system.wounds.max":max,"system.wounds.value":value,
        ...(range ? Object.fromEntries(keys.map(key=>["system.health."+key,thresholds[key]])) : {}),
        ...sceneStatusUpdate({...system,wounds:{...wounds,max,value},health:thresholds},system.scene)};
    return {updates,hasRange:Boolean(range)};
}