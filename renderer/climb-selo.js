/*!
 * <climb-selo> — assinatura "Desenvolvido por Climb" para os sistemas feitos pela Climb.
 * Versão 1.1.0 · repositório: github.com/White-Bear-Climb/climb-selo
 * Um arquivo, sem dependências, funciona em qualquer stack (Next, React, Vue, WordPress, HTML).
 *
 *   <script src="/climb-selo.js" defer></script>
 *   <climb-selo projeto="criativa"></climb-selo>
 *
 * Atributos:
 *   projeto  nome do sistema (vai no utm_source do link)          ex.: "criativa"
 *   tema     "claro" (para fundo escuro, padrão) | "escuro" (para fundo claro) | "auto" (segue o sistema)
 *   tamanho  "completo" (padrão: "Desenvolvido por" + logo) | "compacto" (só a logo)
 *
 * Marca: logo oficial (Drive › Climb › Climb_Logo_01, urso + climb), roxo #4800af e laranja #ff6700 no pingo do "i".
 * No tema claro a logo fica branca e o pingo continua laranja: a Climb assina sem disputar com a marca do cliente.
 */
(() => {
  if (customElements.get("climb-selo")) return;
  // só o "climb" (Climb_Logo_12), recortado rente às letras: a base das letras alinha com a linha do texto
  // logo oficial completa (Climb_Logo_01: urso abraçando o "c" + climb), recortada rente ao desenho.
  // Só o pingo do "i" fica laranja; o resto segue a cor do tema.
  const LOGO = `<svg viewBox="208 399 629 249" aria-hidden="true" focusable="false"><path fill="currentColor" d="M417.93,434.53c-3.02-2.47-10.51-14.88-13.56-15.57l-55.29-2.97c-.17-.89-2.36-11.33-11.9-15.27-8.73-3.61-18.36.39-23.51,6.74-5.61,6.92-4.71,15.16-4.49,16.85-8.64,2.7-21.13,7.73-33.98,17.41-16.81,12.67-26.25,27.28-31.05,36.12,2.34.19,5.14.63,8.2,1.6,1.44.46,2.75.97,3.93,1.5-8.18,5.57-20.37,15.46-30.52,31.27-16.11,25.09-17.42,50.07-17.34,60.89,8.38,13.52,27.74,40.46,63.03,58.17,59.07,29.65,116.52,10.25,127.74,6.21-29.33-9-50.8-33.31-54.85-62.14-4.86-34.59,17.67-59.25,20.75-62.5.05,1.8.41,6.3,3.55,10.69,2.3,3.21,5.07,4.95,6.64,5.77-1.12-3.6-2.27-9.5,0-15.5,4.1-10.88,16.64-14.67,25.78-17.45,5.83-1.77,15.67-3.87,28.33-2.32,3.89-1.79,16.48-8.18,23.73-22.98,5.42-11.06,5.14-21.28,4.73-25.9-13.3-3.54-26.61-7.08-39.91-10.62ZM392.81,446.71c-4.98.82-9.23-3.43-8.41-8.41.5-3.02,2.93-5.45,5.95-5.95,4.98-.82,9.23,3.43,8.41,8.41-.49,3.02-2.93,5.45-5.95,5.95Z"/><path fill="currentColor" d="M427.34,516.82c23.47,0,43.18,16.17,48.81,38.08h-27.21c-4.37-7.48-12.39-12.48-21.59-12.48-13.83,0-25.05,11.32-25.05,25.28s11.22,25.28,25.05,25.28c9.2,0,17.23-5.03,21.59-12.48h27.25c-5.62,21.91-25.34,38.08-48.81,38.08-27.86,0-50.45-22.76-50.45-50.88s22.56-50.91,50.42-50.88Z"/><path fill="currentColor" d="M482.4,566.49h-.03v-91.39h25.4v91.36h.03c-.03.41-.03.8-.03,1.21,0,13.95,5.8,25.28,19.63,25.28v25.63c-27.83,0-45-22.76-45-50.88v-1.21Z"/><rect fill="currentColor" x="537.36" y="516.79" width="25.4" height="101.79"/><path fill="var(--acento)" d="M537.39,498.72v-15.45c0-4.51,3.66-8.16,8.16-8.16h17.21c-8.46,7.87-16.91,15.74-25.37,23.61Z"/><path fill="currentColor" d="M617.43,516.79c12.48,0,23.73,5.18,31.82,13.51,8.09-8.34,19.37-13.51,31.82-13.51,24.58,0,44.5,20.11,44.5,44.91v56.88h-25.4v-56.88c0-10.67-8.59-19.31-19.13-19.31s-19.1,8.66-19.1,19.31v56.88h-25.4v-56.88c0-10.67-8.55-19.31-19.1-19.31s-19.13,8.66-19.13,19.31v56.88h-25.4v-56.88c0-24.8,19.92-44.91,44.53-44.91Z"/><path fill="currentColor" d="M761.06,475.11v48.43c7.38-4.26,15.94-6.71,25.05-6.71,27.83,0,50.42,22.76,50.42,50.88,0,25.71-19.72,47.91-42.63,50.88-15.8,2.05-28.38-5.64-32.87-8.72,0,.91.02,6.72.03,8.72h-8.17c-9.51,0-17.23-7.71-17.23-17.23v-126.25s25.4,0,25.4,0ZM786.08,592.98c13.83,0,25.05-11.32,25.05-25.28s-11.22-25.28-25.05-25.28-25.05,11.32-25.05,25.28,11.22,25.25,25.05,25.28Z"/></svg>`;
  const CSS = `
    :host { display: inline-block; vertical-align: middle; line-height: 1; --acento: #ff6700; }
    /* discreto: sem caixa nem borda, só texto + logo em baixa opacidade; ganha força ao passar o mouse */
    a {
      display: inline-flex; align-items: baseline; gap: .4em;
      /* ajustáveis por quem usa (variáveis CSS atravessam o shadow DOM), ex. versão discreta:
         climb-selo { --climb-selo-opacidade: .55; --climb-selo-fonte: 10px; --climb-selo-altura: 24px; --climb-selo-espaco: 4px .25em; } */
      min-height: var(--climb-selo-altura, 44px); box-sizing: border-box; padding: var(--climb-selo-espaco, 13px .5em); /* área de toque de 44 px, invisível */
      font: 400 var(--climb-selo-fonte, 11px)/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; letter-spacing: .02em;
      text-decoration: none; white-space: nowrap; color: var(--texto);
      opacity: var(--climb-selo-opacidade, .75); transition: opacity .2s ease; /* .75 = contraste AA (4,5:1) */
    }
    a:hover, a:focus-visible { opacity: 1; }
    a:focus-visible { outline: 1.5px solid var(--acento); outline-offset: 2px; border-radius: 6px; }
    /* altura: a haste do "l" do climb = altura das letras altas do texto.
       O urso desce abaixo da base das letras; o deslocamento põe a base do "climb" na linha do texto. */
    svg { height: 1.74em; width: auto; color: var(--logo); display: block; flex: none; position: relative; top: .2em; }
    .compacto .por { display: none; }
    .claro { --texto: rgb(255 255 255 / .85); --logo: #fff; }
    .escuro { --texto: #4b4560; --logo: #4800af; }
    @media (prefers-color-scheme: light) { .auto { --texto: #4b4560; --logo: #4800af; } }
    @media (prefers-color-scheme: dark) { .auto { --texto: rgb(255 255 255 / .85); --logo: #fff; } }
  `;
  class ClimbSelo extends HTMLElement {
    static get observedAttributes() { return ["projeto", "tema", "tamanho"]; }
    connectedCallback() { this.render(); }
    attributeChangedCallback() { if (this.shadowRoot) this.render(); }
    render() {
      const root = this.shadowRoot || this.attachShadow({ mode: "open" });
      const tema = ["claro", "escuro", "auto"].includes(this.getAttribute("tema")) ? this.getAttribute("tema") : "claro";
      const tamanho = this.getAttribute("tamanho") === "compacto" ? "compacto" : "completo";
      const projeto = (this.getAttribute("projeto") || location.hostname).replace(/[^\w.-]/g, "");
      const url = `https://climbonline.com.br/?utm_source=${encodeURIComponent(projeto)}&utm_medium=selo&utm_campaign=desenvolvido-por`;
      root.innerHTML = `<style>${CSS}</style><span class="${tema} ${tamanho}"><a href="${url}" target="_blank" rel="noopener" aria-label="Desenvolvido por Climb (abre climbonline.com.br em nova aba)"><span class="por">Desenvolvido por</span>${LOGO}</a></span>`;
    }
  }
  customElements.define("climb-selo", ClimbSelo);
})();
