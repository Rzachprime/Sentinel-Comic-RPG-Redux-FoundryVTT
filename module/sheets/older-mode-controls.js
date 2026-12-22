const MODULE_PANELS=["green1","green2","yellow1","yellow2","red1"];
const CHANGER_PANELS=MODULE_PANELS.slice(0,3);
const DIVIDED_FLAGS=["divided","dividedPsyche","dividedStatus","poweredMode","civilianMode"];
const clear=(prefix,keys)=>Object.fromEntries(keys.map(key=>[prefix+key,false]));

/** The form change callback sees the saved value before Foundry submits the checkbox. */
export function olderModeControlPatch(system,control) {
    const root="system.", main={"system.mode":"main"};
    const closePanels=keys=>({...main,...clear(root+"modeDisplayed.",keys)});
    switch(control) {
        case "modular":return system.modular
            ? closePanels(MODULE_PANELS)
            : {...main,...clear(root,["powerless","formchanger",...DIVIDED_FLAGS])};
        case "formchanger":return system.formchanger
            ? closePanels(CHANGER_PANELS)
            : {...main,"system.modular":false,"system.powerless":true};
        case "powerless":return system.powerless ? main : null;
        default:return null;
    }
}
