const role = (name, desc, open, close, color, style = "normal") => ({
  name,
  desc,
  open,
  close,
  color,
  style,
});
export const works = {
  id: "obras",
  name: "Mis obras",
  roles: {
    self: role("El yo", "Narra la experiencia y reflexiona", "", "", "#302f2c"),
    inner: role(
      "Voz interior",
      "Cuestiona o confronta al yo",
      "—",
      "",
      "#65558a",
      "italic",
    ),
    dialog: role(
      "Diálogo",
      "Habla directamente con alguien",
      "—",
      "",
      "#326b66",
    ),
    echo: role("Eco", "Recupera palabras o mensajes", "«", "»", "#476785"),
    v_intervencion: role(
      "Intervención interior",
      "Interrumpe la narración",
      "—",
      "—",
      "#804660",
      "italic",
    ),
    v_pensamiento: role(
      "Pensamiento íntimo",
      "Expresa un deseo sin verbalizarlo",
      "‹",
      "›",
      "#84572c",
      "italic",
    ),
    v_evocada: role(
      "Voz evocada",
      "Revive una voz en la memoria",
      "«",
      "»",
      "#43648b",
      "italic",
    ),
    v_cita: role("Cita", "Reproduce palabras literales", "“", "”", "#516642"),
  },
};
const styles = {
  normal: "Regular",
  italic: "Italic",
  bold: "Bold",
  both: "Bold italic",
};
function appearance(key, r) {
  const base = works.roles[key];
  return {
    color: /^#[a-f0-9]{6}$/i.test(r?.color)
      ? r.color
      : base?.color || "#805a90",
    style: Object.hasOwn(styles, r?.style) ? r.style : base?.style || "normal",
  };
}
function type(style) {
  return (
    "font-style:" +
    (["italic", "both"].includes(style) ? "italic" : "normal") +
    ";font-weight:" +
    (["bold", "both"].includes(style) ? 700 : 400)
  );
}
export function paintVoices(keys, roles) {
  let sheet = document.getElementById("voiceStyles");
  if (!sheet) {
    sheet = document.createElement("style");
    sheet.id = "voiceStyles";
    document.head.append(sheet);
  }
  sheet.textContent = keys
    .map((k) => {
      const { color, style } = appearance(k, roles[k]);
      const v = '[data-voice="' + k + '"]',
        b = '[data-v="' + k + '"]';
      return (
        "body :is(" +
        v +
        "," +
        b +
        "){--v:" +
        color +
        ";--wash:color-mix(in srgb,var(--v) 12%,var(--paper))}" +
        'body[data-theme="dark"] :is(' +
        v +
        "," +
        b +
        '),[data-theme="dark"] body :is(' +
        v +
        "," +
        b +
        "){--v:color-mix(in srgb," +
        color +
        " 52%,white)}" +
        "body " +
        v +
        ",body " +
        b +
        " .voiceSample{color:var(--v);" +
        type(style) +
        "}"
      );
    })
    .join("\n");
}
export function roleCard(key, r, esc) {
  const { color, style } = appearance(key, r);
  const input = (label, suffix, value, attrs = "") =>
    "<label>" +
    label +
    "<input " +
    attrs +
    ' name="' +
    key +
    suffix +
    '" value="' +
    esc(value) +
    '"></label>';
  return (
    '<fieldset class="roleCard" data-role="' +
    key +
    '">' +
    input("Voice", "", r.name, 'required pattern=".*\\S.*"') +
    input("Open", "Open", r.open, 'maxlength="16"') +
    input("Close", "Close", r.close, 'maxlength="16"') +
    '<label class="roleDesc">Role &amp; writing style<textarea rows="2" name="' +
    key +
    'Desc" placeholder="How does this voice speak?">' +
    esc(r.desc) +
    "</textarea></label>" +
    '<label>Typography<select name="' +
    key +
    'Style">' +
    Object.entries(styles)
      .map(
        ([id, label]) =>
          '<option value="' +
          id +
          '" ' +
          (style === id ? "selected" : "") +
          ">" +
          label +
          "</option>",
      )
      .join("") +
    "</select></label>" +
    input("Color", "Color", color, 'type="color"') +
    "<output></output></fieldset>"
  );
}
export function previewRole(card) {
  const read = (s) =>
    card.querySelector('[name="' + card.dataset.role + s + '"]').value;
  const sample = card.querySelector("output");
  sample.textContent = read("Open") + (read("") || "Voice") + read("Close");
  sample.style.cssText = type(read("Style")) + ";color:" + read("Color");
}
