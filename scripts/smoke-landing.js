// Run with playwright-cli run-code --filename=scripts/smoke-landing.js
// prettier-ignore
async (page) => {
  const snapshot = new URL(page.url()).searchParams.get("snapshot") === "1";
  const home = "http://localhost:8080/?lang=en" + (snapshot ? "&snapshot=1" : "");
  const errors = [];
  const onError = e => errors.push(e.message);
  page.on("pageerror", onError);
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  const playground = page.locator("#playground");
  const width = playground.locator("input[type=range]");
  const design = playground.getByRole("combobox");
  const source = name => page.getByRole("contentinfo").getByRole("link", {name});
  const checkPreviews = async (count) => {
    const options = page.getByRole("option");
    await options.first().waitFor();
    const previews = await options.evaluateAll(rows => Promise.all(rows.map(async row => {
      const img = row.querySelector("img");
      if (!img) return null;
      await img.decode();
      return img.clientWidth && img.clientHeight ? img.src : null;
    })));
    check(previews.length === count && previews.every(Boolean) && new Set(previews).size === count, "Missing design thumbnails");
    const selected = page.getByRole("option", {selected:true});
    check(await selected.locator("img").getAttribute("src") === await design.locator("img").getAttribute("src"), "Wrong active thumbnail");
  };
  const modal = page.getByRole("dialog");
  try {
    await page.setViewportSize({width: 1280, height: 900});
    await page.goto(home);
    await page.getByRole("img", {name: "Ginger cat"}).waitFor();
    check(await source("Source on GitHub").getAttribute("href") === "https://github.com/mahenzon/embroidery-pattern-generator", "Wrong GitHub source link");
    check(!await page.locator("#playground-title button, #playground select").count(), "Unexpected collapse button or native design selector");
    await button("How it works").click();
    await modal.getByText("Choose an image").waitFor();
    await button("Close").click();
    await button("View chart").click();
    await modal.getByText("DMC threads (20)").waitFor();
    await button("Zoom in").click();
    await button("Fit to screen").click();
    await button("Adjust size and colors").click();
    await design.filter({hasText:"Ginger cat"}).waitFor();
    await design.click();
    await checkPreviews(5);
    await page.getByRole("option", {name:"Sunset over the lake"}).click();
    await design.filter({hasText:"Sunset over the lake"}).waitFor();
    await playground.getByRole("button", {name:"12", pressed:true}).waitFor();
    await page.locator("#playground [role=combobox]:focus").waitFor();
    await page.keyboard.press("Enter");
    await page.locator("[role=option][aria-selected=true]:focus").waitFor();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await design.filter({hasText:"Tulips"}).waitFor();
    await page.locator("#playground [role=combobox]:focus").waitFor();
    for(const name of ["Tulips","Mountain lake","Butterfly"]){
      await page.getByRole("button",{name:new RegExp("^"+name)}).click();
      await design.filter({hasText:name}).waitFor();
    }
    await button("Original").click();
    await playground.getByRole("img",{name:"Butterfly"}).waitFor();
    await button("Chart").click();
    for(const n of [40,120,140]){
      await width.fill(String(n));
      await page.waitForFunction(w=>document.querySelector("#playground canvas")?.width===w*16,n);
      const full = await playground.locator("canvas").evaluate((el,n)=>{
        const ctx = el.getContext("2d", {willReadFrequently:true});
        const box = el.getBoundingClientRect();
        // Both wings must be visible in the outer quarters at every width.
        const wing = (start) => {
          const pixels=ctx.getImageData(start,0,el.width/4,el.height/2).data;
          for(let i=0;i<pixels.length;i+=4)
            if(pixels[i]>50 && pixels[i]<130 && pixels[i+1]<90 && pixels[i+2]>75) return true;
          return false;
        };
        return el.height===n*12 && Math.abs(box.width/box.height-4/3)<0.01 &&
          getComputedStyle(el).objectFit==="contain" && wing(0) && wing(el.width*3/4);
      },n);
      check(full,"Cropped symbol chart at "+n);
    }
    await button("3").click();
    await button("Русский").click();
    await playground.getByRole("img",{name:"Вся схема с символами"}).waitFor();
    await source("Код на GitHub").waitFor();
    await design.filter({hasText:"Бабочка"}).waitFor();
    check(await width.inputValue()==="140" && await button("3").getAttribute("aria-pressed")==="true","Language switch reset chart");
    await button("Схема и нитки DMC").click();
    await modal.getByText("Нитки DMC (3)").waitFor();
    const labels = await modal.locator("#preview-threads ~ ul [lang=ru]").allTextContents();
    check(labels.length === 3 && labels.every(label => /[а-яё]/i.test(label)), "Untranslated thread label in chart");
    await button("Закрыть").click();
    await button("English").click();
    await button("Chart & DMC threads").click();
    const translated = await modal.locator("#preview-threads ~ ul [lang=en]").allTextContents();
    check(translated.length === 3 && translated.every(label => /[a-z]/i.test(label)), "English thread labels missing");
    await button("Close").click();
    await button("Русский").click();
    await button("Схема и нитки DMC").click();
    await button("Редактировать и скачать").click();
    await button("Скачать PDF").waitFor();
    await page.getByText("140 × 105",{exact:true}).waitFor();
    await page.getByText("Нитки DMC (3)").waitFor();
    check(new URL(page.url()).searchParams.get("lang")==="ru","Lost the selected language in the editor");
    await page.reload();
    await button("Скачать PDF").waitFor();
    await page.getByText("140 × 105",{exact:true}).waitFor();
    await page.setViewportSize({width: 360, height: 800});
    await page.goto(home);
    await page.getByRole("link",{name:"Resume editing"}).waitFor();
    check(await design.isVisible(),"Pattern controls should be open on mobile");
    const picker = page.locator('input[type="file"]');
    await picker.setInputFiles({name:"broken.png",mimeType:"image/png",buffer:Buffer.from("invalid")});
    await page.locator("[data-sonner-toast]").filter({hasText:"Unrecognized image format"}).waitFor();
    const portrait = await page.evaluate(()=>{
      const c=document.createElement("canvas");
      c.width=100; c.height=150;
      const ctx=c.getContext("2d");
      ctx.fillStyle="#ea3843"; ctx.fillRect(0,0,100,150);
      ctx.fillStyle="#073a55"; ctx.fillRect(0,0,50,100);
      return c.toDataURL().split(",")[1];
    });
    await picker.setInputFiles({name:"portrait.png",mimeType:"image/png",buffer:Buffer.from(portrait,"base64")});
    await page.getByRole("img",{name:"My photo"}).waitFor();
    await playground.getByText("14.5 × 21.8 cm on 14 ct Aida").waitFor();
    await design.filter({hasText:"My photo"}).waitFor();
    await design.click();
    await checkPreviews(6);
    await page.keyboard.press("Escape");
    await page.getByRole("listbox").waitFor({state:"hidden"});
    await design.filter({hasText:"My photo"}).waitFor();
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Mobile overflow");
    await button("Chart & DMC threads").click();
    await modal.getByText("DMC threads (2)").waitFor();
    await button("Edit and download").click();
    await button("Download PNG").waitFor();
    await page.getByText("80 × 120",{exact:true}).waitFor();
    check(!errors.length,errors.join("\n"));
    return "Landing comparison, gallery, design previews, keyboard selection, source link, uncropped charts, EN/RU controls, photo upload, editor handoff and reload passed";
  } finally { page.off("pageerror",onError); }
}
