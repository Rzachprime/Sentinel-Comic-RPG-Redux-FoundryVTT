// Name fields stay native inputs. Only the unfocused presentation wraps.
const bindings = new WeakMap();

export function fitActorTitle(base, available, measure, wrapOnly = false) {
    const floor = Math.min(base, Math.max(18, base * .5));
    if (measure(base) <= available) return {size:base, wrap:false};
    if (wrapOnly) return {size:base, wrap:true};
    if (measure(floor) > available) return {size:floor, wrap:true};
    let low=floor, high=base;
    for (let step=0; step<9; step++) {
        const middle=(low+high)/2;
        if (measure(middle) <= available) low=middle;
        else high=middle;
    }
    return {size:low, wrap:false};
}

const typography=["fontFamily","fontWeight","fontStyle","fontStretch","letterSpacing","textTransform",
    "textAlign","direction","color","textShadow","fontKerning","fontFeatureSettings","fontVariantCaps",
    "paddingBlockStart","paddingBlockEnd"];

export function bindActorTitleFit(root, {wrapOnly=false} = {}) {
    const doc=root?.ownerDocument, view=doc?.defaultView;
    if (!view?.ResizeObserver) return () => {};
    const canvas=doc.createElement("canvas").getContext("2d");
    if (!canvas) return () => {};
    const cleanup=[];
    for (const wrapper of root.querySelectorAll("[data-scrpg-fit-title]")) {
        const input=wrapper.querySelector(':scope > input[name="name"]');
        if (!input) continue;
        let display=wrapper.querySelector(":scope > .npc-product-name-display");
        const styled=Boolean(display);
        display ??= wrapper.querySelector(":scope > .scrpg-fit-title-display");
        if (!display) {
            display=doc.createElement("span");
            display.className="scrpg-fit-title-display";
            display.setAttribute("aria-hidden","true");
            wrapper.append(display);
        }
        let width=-1;
        function update() {
            const value=input.value;
            const available=wrapper.getBoundingClientRect().width;
            width=available;
            if (!available || !value.trim()) {
                display.textContent=value;
                wrapper.removeAttribute("data-title-fit");
                return;
            }
            wrapper.removeAttribute("data-title-fit");
            if (styled) display.style.removeProperty("font-size");
            const style=view.getComputedStyle(styled ? display : input);
            const base=parseFloat(view.getComputedStyle(input).fontSize);
            if (!(base>0)) return;
            const line=parseFloat(view.getComputedStyle(input).lineHeight)/base || 1.1;
            const letter=parseFloat(style.letterSpacing) || 0;
            const transform=style.textTransform;
            const text=(transform==="uppercase" ? value.toLocaleUpperCase() :
                transform==="lowercase" ? value.toLocaleLowerCase() : value).replace(/\s+/g," ");
            const font=style.fontStyle+" "+style.fontWeight+" ";
            const family=style.fontFamily;
            if ("fontKerning" in canvas) canvas.fontKerning=style.fontKerning;
            if ("letterSpacing" in canvas) canvas.letterSpacing=letter+"px";
            const measure=size=>{
                canvas.font=font+size+"px "+family;
                const m=canvas.measureText(text);
                const left=Math.max(0,m.actualBoundingBoxLeft || 0);
                const right=Math.max(m.width,m.actualBoundingBoxRight || 0);
                return left+right+Math.max(8,size * .9)+4;
            };
            if (!styled) for (const prop of typography) display.style[prop]=style[prop];
            const result=fitActorTitle(base,available,measure,wrapOnly);
            display.style.fontSize=result.size+"px";
            display.style.lineHeight=String(line);
            display.textContent=value;
            wrapper.dataset.titleFit=result.wrap ? "wrap" : "single";
        }
        const observer=new view.ResizeObserver(()=>{
            if (Math.abs(wrapper.getBoundingClientRect().width-width)>.25) update();
        });
        observer.observe(wrapper);
        input.addEventListener("input",update);
        input.addEventListener("blur",update);
        let live=true;
        void doc.fonts?.ready.then(()=>{if(live && wrapper.isConnected) update();});
        update();
        cleanup.push(()=>{
            live=false;
            observer.disconnect();
            input.removeEventListener("input",update);
            input.removeEventListener("blur",update);
        });
    }
    return ()=>cleanup.forEach(stop=>stop());
}

export function registerActorTitleFit(hooks=Hooks) {
    hooks.on("renderActorSheetV2",(sheet,root)=>{
        bindings.get(sheet)?.();
        bindings.set(sheet,bindActorTitleFit(root));
    });
    hooks.on("closeActorSheetV2",sheet=>{
        bindings.get(sheet)?.();
        bindings.delete(sheet);
    });
}
