import {AUTO_DEFEATED_SETTING} from "./scene-defeated.js";

const PREFERENCES=[
    ["heroSheetLayout",{
        scope:"user",type:String,default:"book",
        name:"SCRPG.heroSheet.setting",hint:"SCRPG.heroSheet.hint",
        choices:Object.fromEntries(["book","beta","classic"].map(id=>[id,"SCRPG.heroSheet."+id]))
    }],
    ["coloredDice",{scope:"world",default:true}],
    ["mod",{scope:"client",default:true}],
    ["availableAbilities",{scope:"client",default:true}],
    [AUTO_DEFEATED_SETTING,{scope:"world",default:false}]
];

export function registerSystemSettings(settings) {
    for (const [key,options] of PREFERENCES) {
        const locale="SETTINGS."+key;
        settings.register("scrpg",key,{type:Boolean,config:true,name:locale+".name",hint:locale+".hint",...options});
    }
}
