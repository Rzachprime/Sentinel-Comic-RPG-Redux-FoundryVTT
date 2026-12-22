import { DIE_SIDES } from "./npcs/rules.js";

const entries = (choices, label) => Object.fromEntries(choices.map(key => [key, label(key)]));
const locale = (section, keys) => entries(keys,key=>"SCRPG."+section+"."+key);

const zones = ["green","yellow","red"];
const extraForms = zones.flatMap(zone=>(zone==="red" ? [1] : [1,2]).map(slot=>zone+slot));
const rollModes = [...zones,"villain",...extraForms];
const actions = ["all","attack","defend","boost","hinder","overcome"];
const severityKeys = zones.flatMap(zone=>["minor","major"].map(severity=>zone+severity));
const modifiers = Array.from({length:9},(_,index)=>index-4).filter(Boolean)
    .map(value=>value>0 ? "+"+value : String(value));

// These keys are persisted on existing Actors and Items, so preserve their spelling and menu order.
export const SCRPG = {
    dieTypes:entries(DIE_SIDES.map(sides=>"d"+sides),key=>key),
    scenes:locale("scene",zones),
    baseModes:locale("modes",zones),
    modes:locale("modes",rollModes),
    types:locale("modes",["main",...extraForms]),
    abilityType:entries(["A","I","R"],type=>{
        const path="SCRPG.abilitytypes."+type;
        return {type,desc:path+".display",tooltip:path+".tooltip"};
    }),
    actionType:locale("actionType",actions),
    twistType:locale("twist",severityKeys),
    bonus:locale("minion.bonus",["one","two","three","four"]),
    mod:entries(modifiers,key=>key)
};
