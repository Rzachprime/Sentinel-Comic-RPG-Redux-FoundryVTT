import {SCRPG} from "./config.js";

const INTEGER=/^[+-]?\d+$/;
const POLYMATH_DIE=/^d(?:4|6|8|10|12)$/i;
const STAGES=["green","yellow","red"];
const DARK_PAPER="background: rgba(0, 0, 0, 0.4);";
const FADED_PAPER="--scrpg-muted-ability-paper: color-mix(in srgb, var(--tier-paper) 55%, #e6e7e9); background-color: var(--scrpg-muted-ability-paper);";
const palette=Object.assign(Object.create(null),{villain:"villain"});
for (const stage of STAGES) {
    const extras={green:[1,2,3],yellow:[1,2],red:[1]}[stage];
    for (const key of [stage,...extras.map(n=>stage+n),stage+"minor",stage+"major"]) palette[key]=stage;
}

function findTier(mode) {
    if (["yellow","yellow1","yellow2"].includes(mode)) return 1;
    if (["red","red1"].includes(mode)) return 2;
    return mode==="green" ? 0 : -1;
}

export function isAbilityPaneMuted(mode,actor) {
    const health=actor?.wounds?.value;
    if (mode==="out") return health>0;
    const tier=findTier(mode);
    if (tier<0) return false;
    if (health<=0) return true;
    return tier>Math.max(0,STAGES.indexOf(actor?.scene),STAGES.indexOf(actor?.thirdDieName));
}

export function selectedOption(selected,option) {
    if (selected==null || option==null) return "";
    const [value,key]=[String(selected),String(option)];
    return value===key || INTEGER.test(value) && INTEGER.test(key) && Number(value)===Number(key) ? "selected" : "";
}

export function registerTemplateHelpers(handlebars,getWorld) {
    const translate=key=>key ? getWorld().i18n.localize(key) : "";
    const setting=key=>getWorld().settings.get("scrpg",key);
    const safe=html=>new handlebars.SafeString(html);
    const helpers={
        scrpgStatusDiceLabel(mode,zone){return translate(mode)+" "+translate(zone);},
        scrpgDieLabel(label,styled){
            if (!styled || !POLYMATH_DIE.test(label)) return label;
            const die=String(label).toLowerCase();
            return safe('<span class="scrpg-polymath-die" data-die="'+die+'">'+die+'</span>');
        },
        scrpgSelected:selectedOption,
        color(options){return palette[options.fn(this)];},
        getLocalizeAbilityTypeDescription(type){return translate(SCRPG.abilityType[type]?.desc);},
        getLocalizeAbilityTypeTooltip(type){return translate(SCRPG.abilityType[type]?.tooltip);},
        getLocalizeMinionAbility(action){return translate(SCRPG.actionType[action]);},
        getLocalizeMinionBonus(bonus){return translate(SCRPG.bonus[bonus]);},
        ifSetting(key,options){if (setting(key)) return safe(options.fn(this));},
        getAbilitiesEnabledFromStatusClass(mode,actor,options){
            if (!setting("availableAbilities") || !isAbilityPaneMuted(mode,actor)) return "";
            return options?.hash?.soft ? FADED_PAPER : DARK_PAPER;
        },
        multiple(count,options) {
            const fragments=[];
            for (let n=0;n<count;n++) {
                options.data.index=n+1;
                fragments.push(options.fn(n));
            }
            return fragments.join("");
        }
    };
    for (const [id,handler] of Object.entries(helpers)) handlebars.registerHelper(id,handler);
}
