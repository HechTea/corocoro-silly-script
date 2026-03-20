// ==UserScript==
// @name         Grab and download
// @namespace    http://tampermonkey.net/
// @version      2026-03-20
// @description  try to take over the world!
// @author       You
// @match        https://www.corocoro.jp/chapter/*/viewer
// @icon         https://www.google.com/s2/favicons?sz=64&domain=corocoro.jp
// @require      https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js
// @require      https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js
// @grant        none
// ==/UserScript==

function Delay(ms) {
    const variations = Math.random() * ms * 0.2;
    //console.log(`delay ${ms+variations}`);
    return new Promise((resolve, reject)=>{
        setTimeout(()=>{resolve()}, ms+variations);
    });
}

// Hail GPT.
function insertHoverButton (onclick) {
    // Create the square element
    const square = document.createElement("div");

    // Style it
    Object.assign(square.style, {
        position: "fixed",           // (2) fixed to window
        top: "100px",
        left: "100px",
        width: "4em",
        height: "4em",
        backgroundColor: "#3498db",
        zIndex: 999999,              // (1) on top of everything
        cursor: "grab",
        borderRadius: "8px",
        transition: "opacity 0.3s",
        opacity: "1"
    });

    document.body.appendChild(square);

    // === Click handler ===
    let running = false;
    square.addEventListener("click", async function () {
        if (!running) {
            running = true;
            const animation = square.animate(
                [
                    { transform: 'rotate(0deg)' }, // Start
                    { transform: 'rotate(360deg)' } // End
                ],
                {
                    duration: 2000, // 2 seconds
                    iterations: Infinity,
                    easing: 'linear'
                }
            );

            await customFunction();

            animation.cancel();
            running = false;
        }
    });

    async function customFunction() {
        console.log("Square clicked!");
        await onclick();
    }

    // === Dragging logic ===
    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    square.addEventListener("mousedown", (e) => {
        isDragging = true;
        square.style.cursor = "grabbing";

        offsetX = e.clientX - square.offsetLeft;
        offsetY = e.clientY - square.offsetTop;
    });

    document.addEventListener("mousemove", (e) => {
        if (!isDragging) return;

        let x = e.clientX - offsetX;
        let y = e.clientY - offsetY;

        // (3) constrain within window
        const maxX = window.innerWidth - square.offsetWidth;
        const maxY = window.innerHeight - square.offsetHeight;

        x = Math.max(0, Math.min(x, maxX));
        y = Math.max(0, Math.min(y, maxY));

        square.style.left = x + "px";
        square.style.top = y + "px";
    });

    document.addEventListener("mouseup", () => {
        isDragging = false;
        square.style.cursor = "grab";
    });

    // === Hover transparency logic ===
    let fadeTimeout = null;

    function resetFadeTimer() {
        square.style.opacity = "1";

        if (fadeTimeout) clearTimeout(fadeTimeout);

        fadeTimeout = setTimeout(() => {
            square.style.opacity = "0.5"; // (4) 50% transparent
        }, 2000);
    }

    square.addEventListener("mouseenter", resetFadeTimer);
    square.addEventListener("mousemove", resetFadeTimer);
    square.addEventListener("mouseleave", resetFadeTimer);

    // Start initial fade timer
    resetFadeTimer();
}

function prevPage() {
    document.dispatchEvent(new KeyboardEvent('keydown', {'key': 'ArrowRight', 'code': 'ArrowRight', 'bubbles': true, 'cancelable': true}));
}

function nextPage() {
    document.dispatchEvent(new KeyboardEvent('keydown', {'key': 'ArrowLeft', 'code': 'ArrowLeft', 'bubbles': true, 'cancelable': true}));
    console.log("next page");
}

async function waitForLoad(retry=10, interval=300) {
    while (retry > 0) {
        retry -= 1;
        const img_info = getCurrentImages();
        if (img_info.status !== "ERROR") return true;
        await Delay(interval);
    }
    return false;
}

function fillCanvas(img_elem, canvas) {
    const ctx = canvas.getContext('2d');

    canvas.width = img_elem.naturalWidth;
    canvas.height = img_elem.naturalHeight;

    ctx.drawImage(img_elem, 0, 0);
}

function downloadCanvas(canvas, filename) {
    canvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "image.png";
        a.click();

        URL.revokeObjectURL(url); // clean up
    }, "image/png");
}

// @return{div} canvas container
function newCanvasContainer(img_elem, name_prefix) {
    const page_str = img_elem.getAttribute("alt");
    let page_num_str = null;
    if (page_str === null || !page_str.startsWith("page_")) page_num_str = "unknown";
    else {
        const page_num = Number(page_str.substr("page_".length)) + 1; // in html it stats with 0
        page_num_str = String(page_num).padStart(2, '0');
    }

    const canvas_container = document.createElement("div");
    canvas_container.id = `ht-canvas-page-${page_num_str}`;
    canvas_container.style.cssText = "height: 100%; display: flex; flex-direction: column;";

    //TODO: page number
    const span = document.createElement("span");
    span.style.cssText = 'background: rgba(0, 0, 0, 0.063); width: fit-content; border-radius: 0.5em; padding: 0.1em; position: absolute; bottom: 0px; align-self: center;';
    span.innerText = page_num_str;

    const canvas = document.createElement("canvas");
    canvas.style.cssText = "height: 100%; object-fit: contain;";
    canvas.setAttribute("page", `${name_prefix} - ${page_num_str}`);
    fillCanvas(img_elem, canvas);

    canvas_container.append(span);
    canvas_container.append(canvas);
    return canvas_container;
}

function insertCanvasContainerToExtractionContainer(cCon, eCon) {
    eCon.append(cCon);

    const canvas_width = cCon.clientWidth;

    eCon.setAttribute("last-page-width", canvas_width);
    if (eCon.getAttribute("first-page-width") === null) {
        eCon.setAttribute("first-page-width", canvas_width);
    }

    let curr_eCon_width = Number(eCon.getAttribute("total-page-width")); // 0 if null
    eCon.setAttribute("total-page-width", canvas_width + curr_eCon_width);
    console.log(`Inserted canvas container, new width: ${canvas_width + curr_eCon_width}`);
}

/**
 * @returns{div} extraction_container: a div to hold canvas_container, which includes the canvas as well as some auxiliary indicator
 */
function insertExtractionContainer(filename_prefix) {
    const manga = document.querySelectorAll(".min-h-init-viewer.w-full.bg-dark-gray")[0];

    const overflow_container = document.createElement("div");
    overflow_container.style.cssText = "width: 100%; overflow: clip; display: none;";
    const extraction_container = document.createElement("div");
    extraction_container.id = "ht-extraction-container";
    extraction_container.setAttribute("comic-name-chapter", filename_prefix);
    extraction_container.style.cssText = `height:${window.innerHeight}px; display: flex; flex-flow: row-reverse; transform: translateX(0px); cursor: grab;`;//width: max-content;
    const focus_butt = document.createElement("div");
    focus_butt.id = "ht-focus-butt";
    focus_butt.style.cssText = 'width: 3em; height: 3em; background: rgba(51, 51, 51, 0.5); border-radius: 1.5em; position: absolute; z-index: 2; ';
    focus_butt.onclick = ()=>{extraction_container.scrollIntoView({inline:"start"})};

    overflow_container.append(focus_butt);
    overflow_container.append(extraction_container);
    manga.insertAdjacentElement("afterend", overflow_container);

    // === Dragging logic ===
    let isDragging = false;
    let offsetX = 0;
    let startingX = 0;
    let currWidth = 0;
    let firstWidth = 0;
    let lastWidth = 0;
    //let offsetY = 0;

    extraction_container.addEventListener("mousedown", (e) => {
        isDragging = true;
        extraction_container.style.cursor = "grabbing";

        offsetX = e.clientX - extraction_container.offsetLeft;
        //offsetY = e.clientY - square.offsetTop;

        startingX = Number(extraction_container.style.transform.match(/translateX\((.+)px\)/)[1]);
        currWidth = Number(extraction_container.getAttribute("total-page-width"));
        firstWidth = Number(extraction_container.getAttribute("first-page-width"));
        lastWidth = Number(extraction_container.getAttribute("last-page-width"));
    });

    document.addEventListener("mousemove", (e) => {
        if (!isDragging) return;

        let x = e.clientX - offsetX + startingX;
        //let y = e.clientY - offsetY;

        // (3) constrain within window
        const maxX = currWidth - lastWidth;
        const minX = -firstWidth;

        x = Math.max(minX, Math.min(x, maxX));

        extraction_container.style.transform = `translateX(${x}px)`
    });

    document.addEventListener("mouseup", () => {
        isDragging = false;
        extraction_container.style.cursor = "grab";
    });

    return extraction_container;
}

/**
 * @returns{Object} {status: HEAD|MID|END|ERROR, img_elems: [...]}
 *   HEAD: its the first page
 *   MID:  more to go
 *   END: already ended, current page isn't comic
 *   ERROR...
 */
function getCurrentImages() {
    const result = {status: "ERROR", img_elems: null};
    const container = document.querySelectorAll(".eAvsta_slide_container")[0];
    if (container === undefined) {
        console.error(new Error("comic container not found"));
        return result;
    }
    const lmr = container.querySelectorAll("div.-KWKsa_spread"); // left, middle, right

    if (lmr.length == 3) {
        // in the middle of reading
        result.status = "MID";
        result.img_elems = Array.from(lmr[1].querySelectorAll("img"));
    } else if (lmr.length == 2) {
        // may be first or SNS page
        const tf_match = container.style.transform.match(/translate\((.+)px, .+px\)/);
        if (tf_match && tf_match[1] === "0") {
            // its the first page
            result.status = "HEAD";
            result.img_elems = Array.from(lmr[0].querySelectorAll("img"));
        } else {
            // its the end
            result.status = "END";
            return result;
        }
    } else {
        console.error(`container has ${lmr.length} cached wide-page, dunno which to grab`);
        return result;
    }

    if (result.img_elems === null) throw new Error("Impossible state");
    return result;
}

function getComicNameAndChapter() {
    const name = document.querySelector(".flex.min-w-0.flex-col p.truncate");
    const chapter = document.querySelector(".flex.min-w-0.flex-col h3.truncate");
    if (name === null || chapter === null) throw new Error("Failed to find manga name or chapter");
    return {name: name.innerText, chapter: chapter.innerText};
}

async function downloadImages(e) {
    if (this.running) return;
    this.running = true;
    e.target.style.background = "#EEEEEE";
    e.target.style.cursor = "no-drop";
    const canvas_list = Array.from(document.querySelectorAll("#ht-extraction-container canvas"));
    for (let ci = 0; ci < canvas_list.length; ci++) {
        const canvas = canvas_list[ci];
        canvas.toBlob(function(blob) {
            const url = URL.createObjectURL(blob);

            const a = document.createElement("a");
            a.href = url;
            a.download = `${canvas.getAttribute("page")}.png`;
            a.click();

            URL.revokeObjectURL(url); // clean up
        }, "image/png");
    }
    e.target.style.cursor = "pointer";
    e.target.style.background = "#99FF99";
    this.running = false;
}

async function downloadAsZip(e) {
    if (this.running) return;
    this.running = true;
    e.target.style.background = "#EEEEEE";
    e.target.style.cursor = "no-drop";

    const zip = new JSZip();
    const canvas_list = Array.from(document.querySelectorAll("#ht-extraction-container canvas"));

    // We use a Promise loop to ensure all blobs are generated
    const promises = canvas_list.map((canvas, i) => {
        return new Promise((resolve) => {
            canvas.toBlob((blob) => {
                zip.file(`${canvas.getAttribute("page")}.png`, blob);
                resolve();
            }, 'image/png');
        });
    });

    await Promise.all(promises);

    // Generate the zip file and save it
    const content = await zip.generateAsync({ type: "blob" });
    const extraction_container = document.getElementById("ht-extraction-container");
    saveAs(content, `${extraction_container.getAttribute("comic-name-chapter")}.zip`);

    e.target.style.cursor = "pointer";
    e.target.style.background = "#9999FF";
    this.running = false;
}

function insertDownloadPage(extraction_container) {
    const container = document.createElement("div");
    container.style.cssText = "height: 100%; padding-left: 5em; padding-right: 5em; display: flex; flex-direction: column;";
    const img_dl = document.createElement("span");
    img_dl.innerText = "Download Images";
    img_dl.style.cssText = "font-size: x-large; background: #99FF99; border: 1px solid #66CC66; border-radius: 0.5em; padding: 1em; margin: 2em; cursor: pointer;";
    img_dl.onclick = downloadImages;

    const zip_dl = document.createElement("span");
    zip_dl.innerText = "Download ZIP";
    zip_dl.style.cssText = "font-size: x-large; background: #9999FF; border: 1px solid #6666CC; border-radius: 0.5em; padding: 1em; margin: 2em; cursor: pointer;";
    zip_dl.onclick = downloadAsZip;

    container.append(img_dl);
    container.append(zip_dl);
    extraction_container.append(container);
}

async function extractAllPages(extraction_container, filename_prefix) {
    extraction_container.parentElement.style.display = "";
    while(true) {
        const img_info = getCurrentImages();
        if (img_info.status === "ERROR") return false;
        if (img_info.status === "END") {
            // insert download page
            insertDownloadPage(extraction_container);
            return true;
        }
        img_info.img_elems.forEach((img, id) => {
            const canvas_container = newCanvasContainer(img, filename_prefix);
            insertCanvasContainerToExtractionContainer(canvas_container, extraction_container);
        });
        nextPage();
        await Delay(400);
    }
    throw new Error("Impossible state");
}

(async function() {
    if (!(await waitForLoad())) return; // failed
    console.log("Comic loaded");

    await Delay(500);

    const name_ch = getComicNameAndChapter();
    const filename_prefix = `【${name_ch.name}】${name_ch.chapter}`;
    const extraction_container = insertExtractionContainer(filename_prefix);

    insertHoverButton(async ()=>{await extractAllPages(extraction_container, filename_prefix)});
})();
