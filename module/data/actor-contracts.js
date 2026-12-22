import { NPC_COMBAT_MODIFIER_DEFAULTS } from "../npcs/combat-modifiers.js";
import { DIE_SIDES } from "../npcs/rules.js";

import {LEGACY_MINION_KEYS as countKeys} from "../legacy-minion-roster.js";
const sceneZones=["green","yellow","red"];
const formSlots=["main",...sceneZones.flatMap(zone=>(zone==="red" ? [1] : [1,2]).map(index=>zone+index))];
const fromKeys=(keys,getValue)=>Object.fromEntries(keys.map((key,i)=>[key,getValue(i,key)]));
const fill=(keys,value)=>fromKeys(keys,()=>value);
const words=text=>text.split(" ");
const blanks=text=>fill(words(text),"");
const counters=(setting)=>({setting,current:0});
const wounds=()=>({value:0,max:0});
const diceSlots=()=>({
    ...fill(words("firstDie secondDie thirdDie"),"d4"),
    ...fill(words("firstDieName secondDieName thirdDieName"),"N/A")
});
const principleParts=words("roleplaying minorTwist majorTwist");
const principle=()=>fill(["name",...principleParts],"");
const statusDice=()=>fill(sceneZones,"d8");
const legacyGroupRecords=()=>({
    groups:"1",groupName:fromKeys(countKeys,index=>"Group "+(index+1)),typicalDie:fill(countKeys,"d4")
});
const personalHealth=()=>({...fill(words("greenLow yellowHigh yellowLow redHigh"),0),redLow:1});
const heroPoints=()=>({
    unspent:0,game:fill(countKeys.slice(0,5),false),
    ...fromKeys(countKeys.slice(0,4),()=>fill(countKeys.slice(0,4),false))
});
const characterBase=()=>({
    ...blanks("alias archetype"),wounds:wounds(),mode:"main",modName:"",...diceSlots()
});
const rosterCommon=(dieType="d6")=>({...blanks("alias description notes"),dieType,saveModifier:0});
const singleDieNPC=(dieType,extra={})=>({...rosterCommon(dieType),knockedOut:false,...extra});
const localModifiers=()=>({...NPC_COMBAT_MODIFIER_DEFAULTS});
const personalParties=()=>({
    backIssues:fill(countKeys.slice(0,6),""),
    collections:fill(countKeys.slice(0,6),""),
    collectionPages:[],
    collectionsUsed:fill(countKeys.slice(0,6),false)
});

export const actorDefaults={
    hero:{
        ...characterBase(),firstPrinciple:principle(),secondPrinciple:principle(),
        ...personalParties(),heroPoints:heroPoints(),ascendingDamage:false,
        ...blanks("gender age height eyes hair skin build costume background powerSource personality"),
        health:personalHealth(),
        statusDie:{...statusDice(),...fill(words("civilianGreen civilianYellow civilianRed"),"d8")},
        scene:"green",out:"",
        modeName:fill(formSlots,""),modeDescription:fill(formSlots,""),modeDisplayed:fill(formSlots,false),
        ...fill(words("modular powerlessMode formchanger divided dividedPsyche dividedStatus civilianMode poweredMode persistent exclusive powerless"),false)
    },
    villain:{
        ...characterBase(),...blanks("approach notes"),
        dossier:blanks("biography motivations lairs typicalMinions tactics appearance connections"),
        ...blanks("statusBasis statusRowId statusSource powerRowId qualityRowId"),healthStatusDice:statusDice(),
        ascendingDamage:false,manualStatusDie:"d4",
        villainBuild:{...fill(words("approachHealth archetypeHealth upgradeHealth"),0),heroCount:4}
    },
    environment:{...diceSlots(),description:""},
    scene:{
        difficulty:"easy",heroCount:4,description:"",encounterLinks:[],activeInitiativeId:"",
        initiativeStarted:false,advancedDoomsdayIds:[],twistLog:[],
        greenSpace:counters(2),yellowSpace:counters(4),redSpace:counters(2),options:true
    },
    challenge:{
        difficulty:"easy",challengeType:"easy",
        ...blanks("objective description complication consequences outcome trigger twists nextChallengeUuid visualization"),
        requiredSuccesses:1,successes:0,resolutionRows:[],oneSuccessPerRound:false,twistLog:[]
    },
    twist:{category:"scene",severity:"minor",...blanks("description effect")},
    adventure:{...blanks("summary journalUuid"),encounterLinks:[],twistLog:[]},
    minion:legacyGroupRecords(),
    lieutenant:singleDieNPC("d8",{combatModifiers:localModifiers()}),
    singleMinion:singleDieNPC("d6",{commandedAction:"",combatModifiers:localModifiers()}),
    sidekick:singleDieNPC("d6",{combatModifiers:localModifiers(),...blanks("heroUuid appearance"),startingDie:"d6",active:false}),
    summon:singleDieNPC("d6",{
        commandedAction:"Attack",...blanks("summonerId summonOrigin durationNotes"),
        turnTiming:"summoner-start",durationMode:"scene",dismissed:false
    }),
    summonsRoster:{summonUuids:[]},
    minionGroup:{
        ...rosterCommon(),commandedAction:"",defeatedCount:0,encounterMode:"",memberCards:[],
        encounterCount:0,encounterOnePerHero:false,counts:fill(DIE_SIDES.map(die=>"d"+die),0)
    }
};

export const actorHtmlPaths={
    hero:["costume","out",...formSlots.map(slot=>"modeDescription."+slot),
        ...["firstPrinciple","secondPrinciple"].flatMap(key=>principleParts.map(part=>key+"."+part))],
    villain:["notes"],
    environment:["description"],
    ...fromKeys(words("lieutenant singleMinion sidekick summon"),i=>["notes"]),
    summonsRoster:[],
    minionGroup:["notes"]
};
