const text = "description";
const description = () => ({[text]:""});
const ratings = value => Object.fromEntries(["green","yellow","red"].map(zone=>[zone,value]));
const abilityIcons = () => Object.fromEntries(
    ["attack","defend","overcome","hinder","boost","recover"].map(key=>[key,false])
);
const trait = aux => ({dieType:"d4",...(aux ? {aux} : {}),selected:null,...description()});
const villainBuildOption = () => ({...description(),health:0});

// Track defaults and rich-text permissions in one place. Names and enum
// values are on-disk contracts; the construction logic is independent.
const definitions = [
    ["power",()=>trait("main"),[text]],
    ["quality",()=>trait(),[text]],
    ["ability",()=>({aux:"green",icon:abilityIcons(),type:"A",gameText:"",traitBindings:[]}),["gameText"]],
    ["villainStatus",()=>({...trait(),selected:false}),[text]],
    ["environmentTwist",()=>({type:"greenminor",...description()}),[text]],
    ["heroMinion",()=>({dieType:"d4",action:"attack",form:"N/A",group:1})],
    ["minionForm",()=>({...description(),bonus:"one",group:1}),[text]],
    ["mod",()=>({value:1,persistent:false,exclusive:false,named:true,selected:false})],
    ["principles",()=>({roleplaying:"",minorTwist:"",majorTwist:""}),["roleplaying","minorTwist","majorTwist"]],
    ...["backgrounds","powerSources","archetypes"].map(type=>[type,description,[text]]),
    ["personality",()=>({...description(),out:"",statusDie:ratings("d8")}),[text,"out"]],
    ["initiativeActor",()=>({acted:false,challengeUuid:"",actorUuid:""})],
    ...["villainApproach","villainArchetype"].map(type=>[type,villainBuildOption,[text]])
];

export const itemDefaults=Object.fromEntries(definitions.map(([type,defaults])=>[type,defaults()]));
export const itemHtmlPaths=Object.fromEntries(definitions
    .filter(([, , paths])=>paths).map(([type, , paths])=>[type,paths]));
