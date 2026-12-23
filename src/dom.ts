/** A new element with properties set and children appended; text is never parsed as HTML. */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}
