// The profile and look editor. Everything can be set with buttons and sliders;
// the Advanced tab takes your own CSS for anything the buttons don't cover.
import {
  FONTS, PATTERNS, TRAILS, CURSORS, PRESETS, LIMITS, SECTION_TYPES, presetLook, normalizeProfile, normalizeLook,
  pictureFrom, storeAsset, localAsset, acceptAsset, holdAssets, sanitizeCss, chatStyle, nameStyle, cardHtml, lookCss,
  newSection, profileAssets, pageColors
} from './profile.js'
import {cleanHtml, cleanLink, embedFor, EMBED_SITES} from './html.js'
import {pageHtml, pageStyle} from './page.js'

const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])

const TABS = [
  ['look', 'Look'], ['background', 'Background'], ['chat', 'Chat text'], ['cursor', 'Cursor'], ['card', 'Card and banner'], ['page', 'My page'], ['advanced', 'Advanced']
]

const EXAMPLE_CSS = `/* Your own style code (CSS). It only changes the app window. */

/* Rainbow names in the chat */
.line .who {
  background: linear-gradient(90deg, #ff5f6d, #ffc371, #47e5bc, #6a8dff, #d66bff);
  -webkit-background-clip: text;
  color: transparent;
}

/* A glowing border around the people list */
.tree-pane {
  box-shadow: 0 0 14px var(--copper);
}

/* Bigger talking light */
.led-dot { width: 13px; height: 13px; }
`

const EXAMPLE_PAGE_CSS = `/* Style code for your profile page only. */

/* Glowing section boxes */
.pp-section {
  border: 2px solid var(--copper);
  box-shadow: 0 0 12px var(--copper);
}

/* Big outlined name on the banner */
.pp-name {
  font-size: 34px;
  -webkit-text-stroke: 1px black;
}

/* Style just your second section */
.pp-s2 { transform: rotate(-1deg); }
`

const FX = {'fx-scroll': 'Scrolling', 'fx-blink': 'Blinking', 'fx-rainbow': 'Rainbow', 'fx-glow': 'Glow', 'fx-shake': 'Shake', 'fx-wave': 'Wavy'}
const SIZES = {2: 'Small', 3: 'Normal', 5: 'Big', 6: 'Bigger', 7: 'Huge'}
const toolbar = i => `<div class="rt-bar" data-rt-bar="${i}">
  <button type="button" data-cmd="bold" title="Bold"><b>B</b></button><button type="button" data-cmd="italic" title="Italic"><i>I</i></button>
  <button type="button" data-cmd="underline" title="Underline"><u>U</u></button><button type="button" data-cmd="strikeThrough" title="Crossed out"><s>S</s></button>
  <select data-rt="block" title="Heading"><option value="">Paragraph</option><option value="p">Normal text</option><option value="h2">Heading</option><option value="h3">Small heading</option><option value="blockquote">Quote</option></select>
  <select data-rt="size" title="Text size"><option value="">Size</option>${Object.entries(SIZES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
  <select data-rt="font" title="Font"><option value="">Font</option>${Object.entries(FONTS).map(([k, f]) => `<option value="${k}">${esc(f.label)}</option>`).join('')}</select>
  <label class="rt-color" title="Text color">A<input type="color" data-rt="foreColor" value="#e8a15c"></label>
  <label class="rt-color hl" title="Highlight">▮<input type="color" data-rt="hiliteColor" value="#5c3d1e"></label>
  <button type="button" data-cmd="justifyLeft" title="Left">⇤</button><button type="button" data-cmd="justifyCenter" title="Center">↔</button><button type="button" data-cmd="justifyRight" title="Right">⇥</button>
  <button type="button" data-cmd="insertUnorderedList" title="Bullet list">•≡</button><button type="button" data-cmd="insertOrderedList" title="Numbered list">1≡</button>
  <select data-rt="fx" title="Effects"><option value="">Effects</option>${Object.entries(FX).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
  <button type="button" data-rt-link title="Add a link">Link</button>
  <button type="button" data-cmd="removeFormat" title="Clear formatting">Clear</button>
  <button type="button" data-rt-code title="Edit the page code (HTML) of this section">&lt;/&gt; Code</button>
</div>
<div class="rt-linkrow" hidden><input placeholder="https://..." data-rt-linkurl><button type="button" data-rt-linkadd>Add link</button><button type="button" data-rt-linkcancel>Cancel</button></div>`

function sectionEditor(s, i, count, two, open) {
  const k = (key, v = '') => `data-s="${i}" data-k="${key}"`
  let body = ''
  if (s.type === 'text') {
    body = `${toolbar(i)}<div class="rt" contenteditable="true" data-s="${i}" data-rt-edit spellcheck="true">${s.html}</div>
      <textarea class="rt-code" ${k('html')} spellcheck="false" hidden></textarea>`
  } else if (s.type === 'video' || s.type === 'song') {
    const e = s.url ? embedFor(cleanLink(s.url)) : null
    body = `<input ${k('url')} value="${esc(s.url)}" placeholder="Paste a link from ${EMBED_SITES[s.type]}">
      <p class="small ${s.url && !e ? 'error' : 'muted'}" data-embed-note="${i}">${s.url ? (e ? `${e.site} ${e.kind === 'audio' ? 'player' : 'video'} found.` : `That link can't be played. Try ${EMBED_SITES[s.type]}.`) : `Works with ${EMBED_SITES[s.type]}.`}</p>
      ${s.type === 'song' ? `<label class="check"><input type="checkbox" ${k('autoplay')} ${s.autoplay ? 'checked' : ''}> Start playing when someone opens my page</label>` : ''}`
  } else if (s.type === 'pictures') {
    body = `<div class="pe-pics">${s.images.map((ref, j) => {
      const u = localAsset(ref)
      return `<span class="pic-thumb" style="${u ? `background-image:url('${u}')` : ''}"><button type="button" data-pic-del="${i}:${j}" title="Remove">✕</button></span>`
    }).join('')}${s.images.length < 9 ? `<button type="button" data-pics-add="${i}">Add pictures</button>` : ''}</div>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple data-pics-file="${i}" hidden>
      <p class="muted small">Up to 9. People can click one to see it big.</p>`
  } else if (s.type === 'links') {
    body = `${s.items.map((l, j) => `<div class="pe-row"><input ${k(`items.${j}.label`)} value="${esc(l.label)}" placeholder="Name, like Twitch"><input ${k(`items.${j}.url`)} value="${esc(l.url)}" placeholder="https://..."><button type="button" data-row-del="${i}:items:${j}" title="Remove">✕</button></div>`).join('')}
      ${s.items.length < 16 ? `<button type="button" data-row-add="${i}:items">Add a link</button>` : ''}`
  } else if (s.type === 'details') {
    body = `${s.rows.map((r, j) => `<div class="pe-row"><input ${k(`rows.${j}.label`)} value="${esc(r.label)}" placeholder="Label" class="short"><input ${k(`rows.${j}.value`)} value="${esc(r.value)}" placeholder="What goes here"><button type="button" data-row-del="${i}:rows:${j}" title="Remove">✕</button></div>`).join('')}
      ${s.rows.length < 20 ? `<button type="button" data-row-add="${i}:rows">Add a row</button>` : ''}`
  }
  const where = two ? (s.side === 'left' ? 'left column' : 'right column') : ''
  return `<div class="pe-sec ${open ? 'open' : ''}" data-sec="${i}">
    <div class="pe-sec-head">
      <button type="button" class="pe-sec-toggle" data-sec-open="${i}" title="${open ? 'Close' : 'Edit'} this section"><span class="pe-sec-type">${SECTION_TYPES[s.type]}</span><span class="pe-sec-name">${esc(s.title) || '<i>No title</i>'}</span>${where ? `<span class="muted small">${where}</span>` : ''}<span class="pe-sec-chev">${open ? 'Done ▴' : 'Edit ▾'}</span></button>
      <button type="button" data-sec-move="${i}:-1" title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" data-sec-move="${i}:1" title="Move down" ${i === count - 1 ? 'disabled' : ''}>↓</button>
      <button type="button" data-sec-del="${i}" title="Remove this section">✕</button></div>
    ${open ? `<div class="pe-sec-body">
      <div class="pe-row"><input ${k('title')} value="${esc(s.title)}" placeholder="Title (leave empty for none)" maxlength="60">
      ${two ? `<select ${k('side')}><option value="left" ${s.side === 'left' ? 'selected' : ''}>Left column</option><option value="right" ${s.side !== 'left' ? 'selected' : ''}>Right column</option></select>` : ''}</div>
      ${body}</div>` : ''}
  </div>`
}

const colorField = (path, label, hint = '') => `<label>${label}<span class="pe-color"><input type="color" data-path="${path}"><input type="text" data-hex="${path}" maxlength="7" spellcheck="false"></span>${hint ? `<span class="pe-hint">${hint}</span>` : ''}</label>`
// A color that can follow your look: tick "Own color" to pick one.
const optColor = (path, label, follows) => `<div class="pe-field"><span>${label}</span><span class="pe-color"><label class="check own"><input type="checkbox" data-opt="${path}"> Own color</label><input type="color" data-path="${path}"></span><span class="pe-hint">Not ticked: ${follows}</span></div>`
// invert: the slider shows "see-through" while the profile stores how solid it is.
const range = (path, label, min, max, unit = '', invert = false) => `<label>${label} <span class="muted small" data-out="${path}"></span><input type="range" data-path="${path}" min="${min}" max="${max}" data-unit="${unit}" ${invert ? 'data-invert' : ''}></label>`
const seeThrough = (path, label, invert = false) => range(path, label, 0, 100, '%', invert)
const select = (path, label, options) => `<label>${label}<select data-path="${path}">${Object.entries(options).map(([k, v]) => `<option value="${k}">${esc(typeof v === 'string' ? v : v.label)}</option>`).join('')}</select></label>`
const check = (path, label) => `<label class="check"><input type="checkbox" data-path="${path}"> ${label}</label>`
const picture = (key, label, round = false) => `<div><div class="section-label">${label}</div><div class="pic-row"><span class="pic-thumb ${round ? 'round' : ''}" data-thumb="${key}"></span>
  <button type="button" data-pick="${key}">Choose picture</button><button type="button" data-clear="${key}">Remove</button><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-file="${key}" hidden></div></div>`

function cursorThumb(key, look) {
  const css = lookCss({...look, cursor: key}, () => null)
  const m = css.match(/cursor:url\("([^"]+)"/)
  return m ? `<img src="${m[1]}" alt="">` : ''
}

let draftPage = {sections: [], layout: 'two'} // read by tabHtml for the page builder
let openSec = -1 // the page section being edited
let prevLook = null // the look before a ready-made one, for Undo
let pageColorsOpen = false
function tabHtml(tab, look) {
  switch (tab) {
    case 'look': return `
      <div class="section-label">Start from a ready-made look</div>
      <div class="presets">${Object.entries(PRESETS).map(([k, p]) => {
        const l = presetLook(k)
        return `<button type="button" class="preset" data-preset="${k}"><span class="swatch"><i style="background:${l.bg}"></i><i style="background:${l.panel}"></i><i style="background:${l.accent}"></i><i style="background:${l.text}"></i></span><span>${esc(p.label)}</span></button>`
      }).join('')}</div>
      <p class="pe-hint">A ready-made look sets your colors, font, background, chat area, cursor and trail. Your card, banner and page keep their own settings.${prevLook ? ' <button type="button" id="presetUndo">Undo</button>' : ''}</p>
      <div class="section-label">App colors</div>
      <div class="pe-grid">${colorField('look.accent', 'Highlight', 'Buttons, selected names, your name in chat')}${colorField('look.bg', 'Background', 'Behind everything')}${colorField('look.panel', 'Panels', 'People list, chat and side panel')}${colorField('look.head', 'Top and bottom bars', 'Toolbar and status bar')}${colorField('look.text', 'Text', 'All writing in the app')}${colorField('look.other', "Other people's names", 'Names of others in chat')}</div>
      <div class="section-label">See-through</div>
      <div class="pe-grid">${seeThrough('look.see', 'Panels', true)}${seeThrough('look.headSee', 'Top and bottom bars', true)}</div>
      <p class="pe-hint">0% is solid. Higher lets your background show through.</p>
      <div class="section-label">Text and shape</div>
      <div class="pe-grid">${select('look.font', 'Font', FONTS)}${range('look.size', 'Text size', 11, 20, 'px')}${range('look.radius', 'Rounded corners', 0, 18, 'px')}</div>`
    case 'background': return `
      <div class="pe-grid">${select('look.pattern', 'Pattern', PATTERNS)}${colorField('look.patternColor', 'Pattern color')}</div>
      ${picture('bgImage', 'Background picture')}
      <div class="pe-grid">${select('look.bgMode', 'Picture', {cover: 'Fill the window', tile: 'Repeat it (tile)'})}${range('look.bgDim', 'Darken the picture', 0, 90, '%')}</div>
      <p class="muted small">Animated GIFs keep moving if they're under about 330 KB. Bigger pictures get shrunk.</p>`
    case 'chat': return `
      <div class="section-label">How your messages look to everyone</div>
      <p class="pe-hint">These only change your messages in chat.</p>
      <div class="pe-grid">${select('chat.font', 'Font', {inherit: 'Same as the space', ...FONTS})}${range('chat.size', 'Size', 80, 150, '%')}</div>
      <div class="pe-grid">${optColor('chat.color', 'Message color', 'your Text color from Look')}${optColor('chat.nameColor', 'Your name in chat', 'your Highlight color from Look')}</div>
      <div class="row">${check('chat.bold', 'Bold')}${check('chat.italic', 'Italic')}${check('chat.glow', 'Glow')}</div>
      <div class="section-label">Chat area in your spaces</div>
      <div class="pe-grid">${colorField('look.chatBg', 'Chat background')}${seeThrough('look.chatSee', 'Chat area see-through', true)}</div>
      ${picture('chatImage', 'Chat background picture')}`
    case 'cursor': return `
      <div class="section-label">Mouse cursor</div>
      <div class="choices" data-choices="look.cursor">${Object.entries(CURSORS).map(([k, c]) => `<button type="button" data-value="${k}">${k === 'custom' ? '' : cursorThumb(k, look)}${esc(c.label)}</button>`).join('')}</div>
      ${picture('cursorImage', 'Your own cursor picture (shrunk to 32 × 32)')}
      <div class="section-label">Trail that follows the mouse</div>
      <div class="choices" data-choices="look.trail">${Object.entries(TRAILS).map(([k, v]) => `<button type="button" data-value="${k}">${esc(v)}</button>`).join('')}</div>`
    case 'card': return `
      <p class="pe-hint">Your card shows when someone clicks your name. It uses your page colors from My page.</p>
      ${picture('avatar', 'Profile picture', true)}
      <label>Status <span class="muted small">(one line, like "streaming tonight")</span><input data-path="status" maxlength="${LIMITS.status}"></label>
      <label class="pe-about">Short intro <span class="muted small">(shows on your card and at the top of your page)</span><textarea data-path="about" maxlength="${LIMITS.about}" placeholder="A line or two about you"></textarea></label>
      <div class="section-label">Banner</div>
      ${picture('banner', 'Banner picture (wide ones work best)')}
      <div class="pe-grid">
        ${optColor('banner.color', 'Banner color', 'your bar color from Look')}
        ${optColor('banner.color2', 'Fades into', 'your Highlight color from Look')}
        ${range('banner.height', 'Height on your page', 60, 320, 'px')}
        ${seeThrough('banner.see', 'Banner see-through')}
        ${select('banner.pos', 'Picture shows its', {top: 'Top', center: 'Middle', bottom: 'Bottom'})}
        ${select('banner.mode', 'Picture', {cover: 'Fill the banner', tile: 'Repeat it (tile)'})}
      </div>
      <p class="pe-hint">The two colors show when there's no picture.</p>
      ${check('banner.showName', 'Show my picture and name on the banner')}`
    case 'page': return `
      <p class="pe-hint">People open your page by double-clicking your name. Click a part of the preview to edit it.</p>
      <div class="row">${select('page.layout', 'Layout', {two: 'Two columns, like old MySpace', one: 'One column'})}<button type="button" class="primary" id="peOpenPage">Open my full page</button></div>
      <div class="section-label">Sections</div>
      <div class="pe-add"><span class="muted small">Add:</span>${Object.entries(SECTION_TYPES).map(([k, v]) => `<button type="button" data-sec-add="${k}" ${draftPage.sections.length >= LIMITS.sections ? 'disabled' : ''}>+ ${v}</button>`).join('')}</div>
      <div class="pe-secs">${draftPage.sections.map((sec, i) => sectionEditor(sec, i, draftPage.sections.length, draftPage.layout === 'two', i === openSec)).join('') || '<p class="muted small">No sections yet. Add one above.</p>'}</div>
      <details class="pe-more" ${pageColorsOpen ? 'open' : ''} data-more="colors"><summary>Page colors and see-through</summary>
        <div class="pe-grid">
          ${optColor('page.style.bgColor', 'Page background', 'same as your app background')}
          ${seeThrough('page.style.bgSee', 'Page background see-through')}
          ${optColor('page.style.box', 'Section boxes', 'your Panels color')}
          ${seeThrough('page.style.boxSee', 'Section boxes see-through')}
          ${optColor('page.style.head', 'Section title bars', 'your Highlight color')}
          ${seeThrough('page.style.headSee', 'Title bars see-through')}
          ${optColor('page.style.headText', 'Title bar text', 'picked to be readable')}
          ${optColor('page.style.text', 'Text', 'your Text color')}
          ${optColor('page.style.link', 'Links and labels', 'a lighter Highlight')}
          ${optColor('page.style.name', 'Your name', 'a lighter Highlight')}
        </div>
        ${check('page.style.borders', 'Lines around sections')}
        <p class="pe-hint">These also color your card. See-through only works on your own background color; 0% is solid.</p>
      </details>`
    case 'advanced': return `
      <p class="muted small">Write CSS here for anything the other tabs don't cover. It's applied to the app window in your spaces, for everyone. Pictures must be pasted in as data: links, and nothing is loaded from the internet. The toolbar and Settings always stay usable.</p>
      <textarea data-path="css" spellcheck="false" maxlength="${LIMITS.css}" placeholder="/* for example */&#10;.line .text { letter-spacing: 1px; }"></textarea>
      <p class="css-note muted" id="cssNote"></p>
      <div class="row"><button type="button" id="cssExample">Add an example</button></div>
      <div class="section-label">Profile page style code</div>
      <p class="muted small">CSS for your profile page only. It's used wherever someone opens your page, in any space.</p>
      <textarea data-path="page.css" spellcheck="false" maxlength="${LIMITS.pageCss}" placeholder="/* for example */&#10;.pp-section { border: 2px dashed var(--copper); }"></textarea>
      <p class="css-note muted" id="pageCssNote"></p>
      <div class="row"><button type="button" id="pageCssExample">Add an example</button></div>
      <div class="section-label">Page parts you can style</div>
      <ul class="cheat">
        <li><code>.pp</code> the whole page</li><li><code>.pp-banner</code> the banner</li><li><code>.pp-head</code> picture and name</li>
        <li><code>.pp-avatar</code> your picture</li><li><code>.pp-name</code> your name</li><li><code>.pp-status</code> your status</li>
        <li><code>.pp-intro</code> short intro</li><li><code>.pp-left</code>, <code>.pp-right</code> the columns</li><li><code>.pp-section</code> every section</li>
        <li><code>.pp-s1</code>, <code>.pp-s2</code>… one section</li><li><code>.pp-title</code> section titles</li><li><code>.pp-text</code>, <code>.pp-video</code>, <code>.pp-song</code></li>
        <li><code>.pp-pics img</code> pictures</li><li><code>.pp-links a</code> links</li><li><code>.pp-details th</code>, <code>td</code> details</li>
        <li><code>.fx-rainbow</code>, <code>.fx-glow</code>… text effects</li><li>Your own classes from the <code>&lt;/&gt; Code</code> view</li>
      </ul>
      <div class="section-label">App parts you can style</div>
      <ul class="cheat">
        <li><code>.toolbar</code> top buttons</li><li><code>.tree-pane</code> the people list</li><li><code>.node.person</code> a person</li>
        <li><code>.node.person.speaking</code> someone talking</li><li><code>.led-dot</code> the talking light</li><li><code>.node.chan</code> a room</li>
        <li><code>.info-pane</code> the right panel</li><li><code>.card</code> profile cards</li><li><code>.chat-pane</code> the chat box</li>
        <li><code>.line .who</code> names in chat</li><li><code>.line .text</code> messages</li><li><code>.line .ts</code> times</li>
        <li><code>.composer input</code> where you type</li><li><code>.statusbar</code> bottom bar</li><li><code>--copper</code>, <code>--bg</code>, <code>--cream</code> colors</li>
      </ul>`
  }
  return ''
}

const getPath = (o, path) => path.split('.').reduce((v, k) => v?.[k], o)
function setPath(o, path, value) {
  const keys = path.split('.')
  const last = keys.pop()
  keys.reduce((v, k) => v[k], o)[last] = value
}

// opts: {profile, name, onPreview(draft), onSave(draft), onClose()}
export function openEditor(opts) {
  const dlg = $('profileDialog')
  let draft = normalizeProfile(structuredClone(opts.profile))
  let tab = 'look'
  openSec = draft.page.sections.length === 1 ? 0 : -1
  prevLook = null
  pageColorsOpen = false
  let saved = false

  dlg.innerHTML = `<form method="dialog" class="modal-body">
    <div class="modal-title">Your profile and look</div>
    <div class="pe">
      <nav class="pe-tabs">${TABS.map(([k, l]) => `<button type="button" data-tab="${k}">${l}</button>`).join('')}</nav>
      <div class="pe-main"><div class="pe-page" id="pePage"></div>
        <aside class="pe-preview"><div class="section-label">Preview</div><div id="pePreview"></div>
          <p class="muted small">The app behind this window shows your look as you change it. When you start a space, it's dressed in this look for everyone.</p></aside>
      </div>
    </div>
    <div class="modal-foot"><span class="left"><button type="button" id="peExport">Save to a file</button><button type="button" id="peImport">Load from a file</button></span>
      <button type="button" id="peCancel">Cancel</button><button type="button" class="primary" id="peSave">Save</button></div>
  </form>`

  const preview = () => {
    draft = normalizeProfile(draft)
    holdAssets(profileAssets(draft))
    const L = draft.look
    const sample = `<div class="pv"><div class="log" style="color:${L.text};font-family:${FONTS[L.font].stack.replace(/"/g, "'")}">
      <div class="line"><span class="ts">[9:41]</span> <b class="who" style="${nameStyle(draft.chat)}">&lt;${esc(opts.name)}&gt;</b> <span class="text" style="${chatStyle(draft.chat)}">gg, that was a good round</span></div>
      <div class="line"><span class="ts">[9:42]</span> <b class="who" style="color:${L.other}">&lt;Friend&gt;</b> <span class="text">rematch?</span></div></div></div>`
    $('pePreview').innerHTML = tab === 'page' ? '' : cardHtml(draft, opts.name, esc, localAsset) + (tab === 'card' ? '' : sample)
    if (tab === 'page') {
      $('pePreview').insertAdjacentHTML('beforeend', `<div class="pe-pp-wrap" title="Click a section to edit it"><div class="pe-pp">${pageHtml(draft, opts.name, {url: localAsset, mode: 'preview', id: 'pp-preview'})}</div></div>`)
      pageStyleEl().textContent = pageStyle(draft, localAsset, '#pp-preview').css
    } else pageStyleEl().textContent = ''
    if (tab === 'advanced') {
      const pr = sanitizeCss(draft.page.css, {scope: '#pp-preview', max: LIMITS.pageCss, self: ['.pp']}).removed
      $('pageCssNote').className = `css-note ${pr.length ? 'bad' : 'muted'}`
      $('pageCssNote').textContent = pr.length ? `Left out: ${pr.slice(0, 4).join('; ')}${pr.length > 4 ? '…' : ''}` : (draft.page.css.trim() ? 'Looks good.' : '')
      const {removed} = sanitizeCss(draft.css)
      $('cssNote').className = `css-note ${removed.length ? 'bad' : 'muted'}`
      $('cssNote').textContent = removed.length ? `Left out: ${removed.slice(0, 4).join('; ')}${removed.length > 4 ? '…' : ''}` : (draft.css.trim() ? 'Looks good.' : '')
    }
    opts.onPreview(draft)
  }

  // The color a "follows your look" color shows until you pick your own.
  const followColor = path => {
    const L = draft.look
    const C = pageColors(draft)
    const solid = c => c.startsWith('#') ? c : L.text
    return {
      'chat.color': L.text, 'chat.nameColor': L.accent, 'banner.color': L.head, 'banner.color2': L.accent,
      'page.style.bgColor': L.bg, 'page.style.box': L.panel, 'page.style.head': L.accent, 'page.style.headText': solid(C.headText),
      'page.style.text': L.text, 'page.style.link': solid(C.link), 'page.style.name': solid(C.name)
    }[path] || L.text
  }

  const fill = () => {
    const page = $('pePage')
    draftPage = draft.page
    page.innerHTML = tabHtml(tab, draft.look)
    dlg.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab))
    page.querySelectorAll('[data-path]').forEach(el => {
      const v = getPath(draft, el.dataset.path)
      if (el.type === 'checkbox') el.checked = !!v
      else if (el.type === 'color') el.value = v || followColor(el.dataset.path)
      else if (el.hasAttribute('data-invert')) el.value = 100 - v
      else el.value = v ?? ''
      const out = page.querySelector(`[data-out="${el.dataset.path}"]`)
      if (out) out.textContent = `${el.hasAttribute('data-invert') ? 100 - v : v}${el.dataset.unit || ''}`
    })
    page.querySelectorAll('[data-hex]').forEach(el => { el.value = getPath(draft, el.dataset.hex) })
    page.querySelectorAll('[data-opt]').forEach(el => { el.checked = !!getPath(draft, el.dataset.opt) })
    page.querySelectorAll('[data-choices]').forEach(box => box.querySelectorAll('button').forEach(b => b.classList.toggle('active', getPath(draft, box.dataset.choices) === b.dataset.value)))
    page.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('active', draft.look.preset === b.dataset.preset))
    page.querySelectorAll('[data-thumb]').forEach(el => {
      const key = el.dataset.thumb
      const url = key === 'avatar' ? draft.avatar : key === 'banner' ? localAsset(draft.banner.image) : localAsset(draft.look[key])
      el.style.backgroundImage = url ? `url("${url}")` : ''
    })
    preview()
  }

  dlg.querySelector('.pe-tabs').onclick = e => {
    const b = e.target.closest('[data-tab]')
    if (b) { tab = b.dataset.tab; fill() }
  }

  const page = $('pePage')
  page.addEventListener('input', e => {
    const el = e.target
    if (el.dataset.path) {
      const path = el.dataset.path
      const invert = el.hasAttribute('data-invert')
      let v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value
      if (invert) v = 100 - v
      if (path.startsWith('look.')) draft.look.preset = ''
      setPath(draft, path, v)
      // Picking a color for something that follows your look means you want your own
      const opt = el.type === 'color' && page.querySelector(`[data-opt="${path}"]`)
      if (opt) opt.checked = true
      const hex = page.querySelector(`[data-hex="${path}"]`)
      if (hex) hex.value = v
      const out = page.querySelector(`[data-out="${path}"]`)
      if (out) out.textContent = `${invert ? 100 - v : v}${el.dataset.unit || ''}`
      if (path === 'look.accent' && tab === 'cursor') return fill()
      if (path === 'page.layout') return fill()
      preview()
    } else if (el.matches('[data-rt-edit]')) {
      draft.page.sections[Number(el.dataset.s)].html = el.innerHTML
      preview()
    } else if (el.dataset.s !== undefined && el.dataset.k) {
      const sec = draft.page.sections[Number(el.dataset.s)]
      if (!sec) return
      setPath(sec, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value)
      if (el.dataset.k === 'title') {
        const name = page.querySelector(`.pe-sec[data-sec="${el.dataset.s}"] .pe-sec-name`)
        if (name) name.textContent = el.value || 'No title'
      }
      if (el.dataset.k === 'side') return fill()
      if (el.dataset.k === 'url' && (sec.type === 'video' || sec.type === 'song')) {
        const note = page.querySelector(`[data-embed-note="${el.dataset.s}"]`)
        const e = embedFor(cleanLink(el.value))
        const sites = EMBED_SITES[sec.type]
        note.className = `small ${el.value.trim() && !e ? 'error' : 'muted'}`
        note.textContent = !el.value.trim() ? `Works with ${sites}.` : e ? `${e.site} ${e.kind === 'audio' ? 'player' : 'video'} found.` : `That link can't be played. Try ${sites}.`
      }
      preview()
    } else if (el.dataset.hex) {
      const v = el.value.trim().toLowerCase()
      if (/^#[0-9a-f]{6}$/.test(v)) {
        draft.look.preset = ''
        setPath(draft, el.dataset.hex, v)
        page.querySelector(`[data-path="${el.dataset.hex}"]`).value = v
        preview()
      }
    }
  })
  page.addEventListener('change', async e => {
    const el = e.target
    if (el.dataset.opt) {
      setPath(draft, el.dataset.opt, el.checked ? page.querySelector(`[data-path="${el.dataset.opt}"]`).value : '')
      preview()
    } else if (el.dataset.file) {
      const key = el.dataset.file
      const file = el.files[0]
      el.value = ''
      if (!file) return
      const sizes = {
        banner: {maxW: 1600, maxH: 640, maxBytes: LIMITS.banner},
        avatar: {maxW: 128, maxH: 128, maxBytes: LIMITS.avatar, square: true},
        bgImage: {maxW: 1920, maxH: 1200, maxBytes: LIMITS.bgImage},
        chatImage: {maxW: 1400, maxH: 900, maxBytes: LIMITS.chatImage},
        cursorImage: {maxW: 32, maxH: 32, maxBytes: LIMITS.cursorImage, png: true}
      }[key]
      try {
        const data = await pictureFrom(file, sizes)
        // The draft is rebuilt while we wait, so read it only after the picture is stored
        const ref = key === 'avatar' ? data : await storeAsset(data)
        if (key === 'avatar') draft.avatar = ref
        else if (key === 'banner') draft.banner.image = ref
        else {
          draft.look[key] = ref
          if (key === 'cursorImage') draft.look.cursor = 'custom'
        }
        fill()
      } catch (err) {
        alertLine(err.message)
      }
    } else if (el.dataset.picsFile !== undefined) {
      const idx = Number(el.dataset.picsFile)
      const files = [...el.files].slice(0, 9 - (draft.page.sections[idx]?.images.length || 0))
      el.value = ''
      const refs = []
      for (const file of files) {
        try {
          refs.push(await storeAsset(await pictureFrom(file, {maxW: 1400, maxH: 1400, maxBytes: LIMITS.picture})))
        } catch (err) { alertLine(err.message) }
      }
      // The draft is rebuilt while we wait, so look the section up again now
      const sec = draft.page.sections[idx]
      if (sec && sec.type === 'pictures') sec.images.push(...refs.slice(0, 9 - sec.images.length))
      fill()
    } else if (el.dataset.rt) {
      const i = Number(el.closest('[data-rt-bar]').dataset.rtBar)
      const v = el.value
      if (el.tagName === 'SELECT') el.value = ''
      if (!v) return
      if (el.dataset.rt === 'block') rtExec(i, 'formatBlock', `<${v}>`)
      else if (el.dataset.rt === 'size') rtExec(i, 'fontSize', v)
      else if (el.dataset.rt === 'font') rtExec(i, 'fontName', FONTS[v].stack)
      else if (el.dataset.rt === 'fx') rtWrap(i, v)
      else rtExec(i, el.dataset.rt, v)
    }
  })

  // ---------- the text sections' toolbar ----------
  let savedRange = null
  let savedEdit = null
  const onSelection = () => {
    const sel = getSelection()
    if (!sel.rangeCount || !sel.anchorNode) return
    const node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement
    const ed = node?.closest?.('[data-rt-edit]')
    if (ed && page.contains(ed)) { savedRange = sel.getRangeAt(0).cloneRange(); savedEdit = ed }
  }
  document.addEventListener('selectionchange', onSelection)
  const editFor = i => page.querySelector(`[data-rt-edit][data-s="${i}"]`)
  function rtRestore(i) {
    const ed = editFor(i)
    if (!ed || ed.hidden) return null
    ed.focus()
    if (savedEdit === ed && savedRange) {
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(savedRange)
    }
    return ed
  }
  function rtSync(ed) {
    draft.page.sections[Number(ed.dataset.s)].html = ed.innerHTML
    preview()
  }
  function rtExec(i, cmd, value = null) {
    const ed = rtRestore(i)
    if (!ed) return
    document.execCommand('styleWithCSS', false, cmd !== 'fontSize')
    document.execCommand(cmd, false, value)
    rtSync(ed)
  }
  function rtWrap(i, cls) {
    const ed = rtRestore(i)
    const sel = getSelection()
    if (!ed || !sel.rangeCount || sel.getRangeAt(0).collapsed) return alertLine('Select some text first, then pick an effect.')
    const r = sel.getRangeAt(0)
    const span = document.createElement('span')
    span.className = cls
    span.append(r.extractContents())
    r.insertNode(span)
    rtSync(ed)
  }
  page.addEventListener('mousedown', e => {
    // Keeps the text selected while a toolbar button is pressed.
    if (e.target.closest('.rt-bar button')) e.preventDefault()
  })
  // Click a section in the page preview to edit it
  $('pePreview').addEventListener('click', e => {
    const sec = e.target.closest('#pp-preview .pp-section')
    const m = sec && sec.className.match(/\bpp-s(\d+)\b/)
    if (!m) return
    openSec = Number(m[1]) - 1
    fill()
    page.querySelector('.pe-sec.open')?.scrollIntoView({block: 'start', behavior: 'smooth'})
  })
  page.addEventListener('toggle', e => {
    if (e.target.dataset?.more === 'colors') pageColorsOpen = e.target.open
  }, true)

  page.addEventListener('click', e => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.preset) {
      const keep = {bgImage: draft.look.bgImage, chatImage: draft.look.chatImage, cursorImage: draft.look.cursorImage}
      if (!prevLook) prevLook = structuredClone(draft.look)
      draft.look = {...presetLook(b.dataset.preset), ...keep}
      return fill()
    }
    if (b.id === 'presetUndo') {
      if (prevLook) draft.look = prevLook
      prevLook = null
      return fill()
    }
    if (b.dataset.secOpen !== undefined) {
      const i = Number(b.dataset.secOpen)
      openSec = openSec === i ? -1 : i
      fill()
      page.querySelector(`.pe-sec[data-sec="${i}"]`)?.scrollIntoView({block: 'nearest'})
      return
    }
    if (b.closest('[data-choices]')) {
      const path = b.closest('[data-choices]').dataset.choices
      setPath(draft, path, b.dataset.value)
      draft.look.preset = ''
      if (path === 'look.cursor' && b.dataset.value === 'custom' && !draft.look.cursorImage) page.querySelector('[data-file="cursorImage"]').click()
      return fill()
    }
    if (b.dataset.pick) return page.querySelector(`[data-file="${b.dataset.pick}"]`).click()
    if (b.dataset.clear) {
      const key = b.dataset.clear
      if (key === 'avatar') draft.avatar = null
      else if (key === 'banner') draft.banner.image = null
      else {
        draft.look[key] = null
        if (key === 'cursorImage' && draft.look.cursor === 'custom') draft.look.cursor = 'normal'
      }
      return fill()
    }
    if (b.dataset.secAdd) {
      draft.page.sections.push(newSection(b.dataset.secAdd))
      openSec = draft.page.sections.length - 1
      fill()
      page.querySelector('.pe-sec.open')?.scrollIntoView({block: 'nearest'})
      return
    }
    if (b.dataset.secDel !== undefined) {
      const i = Number(b.dataset.secDel)
      const sec = draft.page.sections[i]
      const filled = sec && (sec.html || sec.url || sec.images?.length || sec.items?.some(x => x.url) || sec.rows?.some(x => x.value))
      if (filled && !confirm(`Remove the "${sec.title || SECTION_TYPES[sec.type]}" section? You can still press Cancel at the bottom to undo all changes.`)) return
      draft.page.sections.splice(i, 1)
      if (openSec === i) openSec = -1
      else if (openSec > i) openSec--
      return fill()
    }
    if (b.dataset.secMove) {
      const [i, d] = b.dataset.secMove.split(':').map(Number)
      const list = draft.page.sections
      if (list[i + d]) {
        [list[i], list[i + d]] = [list[i + d], list[i]]
        if (openSec === i) openSec = i + d
        else if (openSec === i + d) openSec = i
      }
      return fill()
    }
    if (b.dataset.rowAdd) {
      const [i, key] = b.dataset.rowAdd.split(':')
      draft.page.sections[Number(i)][key].push(key === 'items' ? {label: '', url: ''} : {label: '', value: ''})
      return fill()
    }
    if (b.dataset.rowDel) {
      const [i, key, j] = b.dataset.rowDel.split(':')
      draft.page.sections[Number(i)][key].splice(Number(j), 1)
      return fill()
    }
    if (b.dataset.picsAdd !== undefined) return page.querySelector(`[data-pics-file="${b.dataset.picsAdd}"]`).click()
    if (b.dataset.picDel) {
      const [i, j] = b.dataset.picDel.split(':').map(Number)
      draft.page.sections[i].images.splice(j, 1)
      return fill()
    }
    if (b.dataset.cmd) return rtExec(Number(b.closest('[data-rt-bar]').dataset.rtBar), b.dataset.cmd)
    if (b.dataset.rtLink !== undefined) {
      const row = b.closest('.pe-sec').querySelector('.rt-linkrow')
      row.hidden = false
      row.querySelector('input').focus()
      return
    }
    if (b.dataset.rtLinkcancel !== undefined) { b.closest('.rt-linkrow').hidden = true; return }
    if (b.dataset.rtLinkadd !== undefined) {
      const row = b.closest('.rt-linkrow')
      let url = row.querySelector('input').value.trim()
      if (url && !/^(https?:\/\/|mailto:)/i.test(url)) url = `https://${url}`
      if (!/^(https?:\/\/|mailto:)[^\s"'<>]+$/i.test(url)) return alertLine('That link should start with https://')
      row.hidden = true
      row.querySelector('input').value = ''
      const i = Number(b.closest('.pe-sec').dataset.sec)
      const ed = rtRestore(i)
      if (!ed) return
      if (getSelection().rangeCount && !getSelection().getRangeAt(0).collapsed) document.execCommand('createLink', false, url)
      else document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(url)}</a>`)
      return rtSync(ed)
    }
    if (b.dataset.rtCode !== undefined) {
      const box = b.closest('.pe-sec')
      const ed = box.querySelector('[data-rt-edit]')
      const ta = box.querySelector('.rt-code')
      const i = Number(box.dataset.sec)
      if (!ed.hidden) {
        ta.value = cleanHtml(ed.innerHTML, LIMITS.text).replace(/(<\/(p|div|h[1-4]|li|ul|ol|blockquote|table|tr)>|<br>)/g, '$1\n')
        ed.hidden = true
        ta.hidden = false
        b.classList.add('active')
        box.querySelectorAll('.rt-bar [data-cmd], .rt-bar select, .rt-bar input, [data-rt-link]').forEach(c => { c.disabled = true })
        ta.focus()
      } else {
        ed.innerHTML = cleanHtml(ta.value, LIMITS.text)
        draft.page.sections[i].html = ed.innerHTML
        ed.hidden = false
        ta.hidden = true
        b.classList.remove('active')
        box.querySelectorAll('.rt-bar [data-cmd], .rt-bar select, .rt-bar input, [data-rt-link]').forEach(c => { c.disabled = false })
        preview()
      }
      return
    }
    if (b.id === 'peOpenPage') return opts.openPage?.(normalizeProfile(draft))
    if (b.id === 'pageCssExample') {
      draft.page.css = (draft.page.css.trim() ? draft.page.css + '\n\n' : '') + EXAMPLE_PAGE_CSS
      return fill()
    }
    if (b.id === 'cssExample') {
      draft.css = (draft.css.trim() ? draft.css + '\n\n' : '') + EXAMPLE_CSS
      return fill()
    }
  })

  function alertLine(msg) {
    let n = dlg.querySelector('.pe-error')
    if (!n) {
      n = document.createElement('p')
      n.className = 'error small pe-error'
      $('pePage').prepend(n)
    }
    n.textContent = msg
  }

  const close = () => {
    holdAssets([])
    dlg.close()
  }
  const pageStyleEl = () => {
    let el = document.getElementById('pePageStyle')
    if (!el) { el = document.createElement('style'); el.id = 'pePageStyle'; document.head.append(el) }
    return el
  }
  $('peCancel').onclick = close
  $('peSave').onclick = () => {
    saved = true
    opts.onSave(normalizeProfile(draft))
    close()
  }
  dlg.onclose = () => {
    document.removeEventListener('selectionchange', onSelection)
    pageStyleEl().textContent = ''
    if (!saved) opts.onClose()
  }

  $('peExport').onclick = () => {
    const d = normalizeProfile(draft)
    const assets = {}
    for (const ref of profileAssets(d)) if (localAsset(ref)) assets[ref] = localAsset(ref)
    const {pid, ...rest} = d
    void pid
    const blob = new Blob([JSON.stringify({lodgeProfile: 1, profile: rest, assets}, null, 1)], {type: 'application/json'})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${(opts.name || 'my').replace(/[^\w-]+/g, '_')}-lodge-profile.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  $('peImport').onclick = () => $('importFile').click()
  $('importFile').onchange = async () => {
    const file = $('importFile').files[0]
    $('importFile').value = ''
    if (!file) return
    try {
      if (file.size > 2_000_000) throw new Error('That file is too big to be a Lodge profile.')
      const data = JSON.parse(await file.text())
      if (!data || data.lodgeProfile !== 1) throw new Error("That file isn't a Lodge profile.")
      for (const [ref, url] of Object.entries(data.assets || {})) {
        if (await acceptAsset(ref, url)) await storeAsset(url)
      }
      const p = normalizeProfile({...data.profile, pid: draft.pid})
      for (const k of ['bgImage', 'chatImage', 'cursorImage']) if (p.look[k] && !localAsset(p.look[k])) p.look[k] = null
      if (p.banner.image && !localAsset(p.banner.image)) p.banner.image = null
      for (const sec of p.page.sections) if (sec.images) sec.images = sec.images.filter(localAsset)
      p.look = normalizeLook(p.look)
      draft = p
      fill()
    } catch (err) {
      alertLine(err.message || "That file couldn't be read.")
    }
  }

  fill()
  dlg.showModal()
}
