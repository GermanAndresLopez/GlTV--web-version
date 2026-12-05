/* Flechas de desplazamiento para las filas horizontales (escritorio). */
const wrapped = new WeakSet();

function wrapRow(row) {
  if (wrapped.has(row)) return;
  wrapped.add(row);
  const wrap = document.createElement("div");
  wrap.className = "row-wrap";
  row.parentNode.insertBefore(wrap, row);
  wrap.appendChild(row);
  const mk = (cls, label, txt) => {
    const b = document.createElement("button");
    b.className = "row-arrow " + cls;
    b.type = "button";
    b.textContent = txt;
    b.setAttribute("aria-label", label);
    b.tabIndex = -1; // el teclado ya se mueve con Tab/flechas entre tarjetas
    wrap.appendChild(b);
    return b;
  };
  const prev = mk("prev", "Anterior", "‹"), next = mk("next", "Siguiente", "›");
  const update = () => {
    prev.hidden = row.scrollLeft < 8;
    next.hidden = row.scrollLeft + row.clientWidth >= row.scrollWidth - 8;
  };
  const go = (dir) => row.scrollBy({ left: dir * row.clientWidth * 0.85, behavior: "smooth" });
  prev.addEventListener("click", () => go(-1));
  next.addEventListener("click", () => go(1));
  row.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(row);
  new MutationObserver(update).observe(row, { childList: true });
  update();
}

export function setupRowArrows() {
  document.querySelectorAll(".poster-row").forEach(wrapRow);
}
