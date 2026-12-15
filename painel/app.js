const real = v => "R$\u00a0" + Math.round(v).toLocaleString("pt-BR");
const pct = v => Math.round(v * 100) + "%";
const esc = s => String(s).replace(/R\$\s*/g, "R$\u00a0").replace(/[\u2013\u2014]/g, ",").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dia = iso => new Date(iso + "T12:00:00");
const fmt = (iso, op) => dia(iso).toLocaleDateString("pt-BR", op);
const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

let D, categoria = "Standard", escolhida = null;

fetch("dados.json").then(r => r.json()).then(dados => {
  D = dados;
  document.getElementById("hoje").textContent = fmt(D.hoje, { day: "numeric", month: "long", year: "numeric" });
  porId("hoje").dateTime = D.hoje;
  resumo();
  prepararMeses();
  botoes("categorias", Object.keys(D.categorias), categoria, "radio", c => { categoria = c; calendario(); previa(); });
  escolhida = D.calendario[0].data;
  calendario();
  previa();
  pace(0);
  buracos();
  ligarLista();
  simulacao();
}).catch(() => {
  document.getElementById("resumo").textContent =
    "Os dados não carregaram. Rode python vitrine.py na pasta do projeto e abra o endereço que ele mostrar.";
});

function resumo() {
  let sobe = 0, desce = 0, vendidos = 0;
  for (const n of D.calendario) for (const c of Object.values(n.categorias)) {
    if (c.acao === "subir") sobe++;
    if (c.acao === "baixar") desce++;
    vendidos += c.vendidos;
  }
  const total = D.calendario.length * Object.keys(D.categorias).length;
  document.getElementById("resumo").innerHTML =
    `<span><b>${pct(vendidos / (D.quartos * D.calendario.length))}</b> de ocupação nas 90 noites</span>
    <span class="subir"><b>${sobe}</b> aumentos</span>
    <span class="manter"><b>${total - sobe - desce}</b> sem mudança</span>
    <span class="baixar"><b>${desce}</b> reduções</span>`;
}

function botoes(id, nomes, ativo, papel, aoEscolher) {
  const caixa = document.getElementById(id);
  const attr = papel === "radio" ? "aria-checked" : "aria-selected";
  caixa.innerHTML = nomes.map(n => `<button type="button" tabindex="${n === ativo ? 0 : -1}" role="${papel === "radio" ? "radio" : "tab"}" ${attr}="${n === ativo}">${esc(n)}</button>`).join("");
  caixa.onkeydown = e => {
    const delta = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
    if (!delta) return;
    e.preventDefault();
    const items = [...caixa.children];
    const next = items[(items.indexOf(e.target) + delta + items.length) % items.length];
    next.focus();
    next.click();
  };
  caixa.querySelectorAll("button").forEach((b, i) => b.addEventListener("click", () => {
    caixa.querySelectorAll("button").forEach(x => { x.tabIndex = -1; x.setAttribute(attr, "false"); });
    b.tabIndex = 0;
    b.setAttribute(attr, "true");
    aoEscolher(nomes[i], i);
  }));
}

const porId = id => document.getElementById(id);
let mesesCalendario = [], indiceMes = 0;

const icone = path => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const sinais = {
  subir: icone("M5 19L19 5M6 5H19V18"),
  baixar: icone("M5 5L19 19M6 19H19V6"),
  manter: icone("M5 12H19")
};
const nomesAcoes = {subir:"Subir", baixar:"Baixar", manter:"Manter"};
const botaoAnterior = porId("anterior"), botaoProximo = porId("proximo");
botaoAnterior.innerHTML = icone("M15 5L8 12L15 19");
botaoProximo.innerHTML = icone("M9 5L16 12L9 19");
for (const [acao, desenho] of Object.entries(sinais)) {
  document.querySelector(".como-ler ." + acao).insertAdjacentHTML("afterbegin", desenho);
}

function prepararMeses() {
  mesesCalendario = [...new Set(D.calendario.map(n => n.data.slice(0, 7)))];
  function mudar(delta) {
    const destino = indiceMes + delta;
    if (!mesesCalendario[destino]) return;
    indiceMes = destino;
    escolhida = D.calendario.find(n => n.data.startsWith(mesesCalendario[destino])).data;
    calendario();
  }
  botaoAnterior.onclick = () => mudar(-1);
  botaoProximo.onclick = () => mudar(1);
}

function calendario() {
  const mes = mesesCalendario[indiceMes];
  const noites = D.calendario.filter(n => n.data.startsWith(mes));
  const inicio = noites[0].data;
  porId("periodo").textContent = fmt(inicio, { month: "long", year: "numeric" });
  botaoAnterior.setAttribute("aria-disabled", String(indiceMes === 0));
  botaoProximo.setAttribute("aria-disabled", String(indiceMes === mesesCalendario.length - 1));
  const el = porId("calendario");
  const semana = SEMANA.map(s => `<div class="dia-semana" aria-hidden="true">${s}</div>`).join("");
  const dias = noites.map(n => {
    const c = n.categorias[categoria];
    const occ = c.vendidos / c.quartos;
    const especial = [n.evento,n.feriado].filter(Boolean).join(", ");
    const rotulo = `${fmt(n.data, { weekday: "long", day: "numeric", month: "long" })}, ${categoria} ${pct(occ)} vendido, ` +
      `sugestão ${real(c.sugerido)}, ${c.acao}` + (especial ? ", " + especial : "");
    return `<button class="noite ${c.acao}" data-d="${n.data}" aria-pressed="${n.data === escolhida}" aria-label="${esc(rotulo)}">
      <span class="data">${dia(n.data).getDate()}${especial ? '<i class="evento"></i>' : ''}${sinais[c.acao]}</span>
      <span class="preco${c.sugerido >= 1000 ? " milhar" : ""}"><span class="moeda">R$&nbsp;</span>${Math.round(c.sugerido)}</span>
      <span class="regua"><i style="width:${pct(occ)}"></i></span>
    </button>`;
  });
  el.innerHTML = semana + '<div aria-hidden="true"></div>'.repeat((dia(inicio).getDay()+6)%7) + dias.join("");
  el.onclick = e => {
    const botao = e.target.closest(".noite");
    if (!botao) return;
    escolhida = botao.dataset.d;
    el.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
    botao.setAttribute("aria-pressed", "true");
    detalhe();
    if (window.innerWidth <= 900) mostrarDetalhe();
  };
  detalhe();
}

function mostrarDetalhe() {
  const painel = porId("detalhe");
  painel.focus({preventScroll:true});
  painel.scrollIntoView({block:"start"});
}

function detalhe() {
  const n = D.calendario.find(x => x.data === escolhida);
  const c = n.categorias[categoria];
  const diferenca = Math.abs(Math.round(c.sugerido) - Math.round(c.atual));
  const ajuste = c.acao === "manter" ? "Manter preço" : nomesAcoes[c.acao] + " " + real(diferenca);
  const data = fmt(n.data, { weekday:"long", day:"numeric", month:"long" });
  const motivos = item => item.motivos.map(m => `<p>${esc(m)}</p>`).join("");
  const tags = [n.evento,n.feriado].filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join(" ");
  const outras = Object.entries(n.categorias).filter(([nome]) => nome !== categoria)
    .map(([nome,item]) => `<div class="outra">
      <div class="linha"><b>${esc(nome)}</b><strong class="${item.acao}">${sinais[item.acao]} ${real(item.sugerido)}</strong></div>
      <p>Tarifa atual de ${real(item.atual)}. Vendas de ${item.vendidos} dos ${item.quartos} quartos, contra ${item.vendidos_ano_anterior} no ano passado.</p>
      ${motivos(item)}</div>`).join("");
  const concorrentes = n.concorrentes.map(item => `<div class="linha"><span>${esc(item.nome)}</span><b>${item.esgotado ? "Esgotado" : real(item.preco)}</b></div>`).join("");
  const painel = porId("detalhe");
  painel.innerHTML = `
    <div class="decisao">
      <h3>${data}</h3>${tags}
      <div class="tipo">${esc(categoria)}<span>${n.antecedencia === 0 ? "Hoje" : n.antecedencia === 1 ? "Amanhã" : "Daqui a " + n.antecedencia + " dias"}</span></div>
      <div class="linha valores">
        <div>Tarifa sugerida<strong>${real(c.sugerido)}</strong></div>
        <b class="ajuste ${c.acao}">${sinais[c.acao]} ${ajuste}</b>
      </div>
      <p class="atual">Tarifa atual de ${real(c.atual)}</p>
    </div>
    <div class="explicacao">
      <h4>Por que esse preço?</h4>
      ${motivos(c)}
      <div class="ocupacao">
        <div class="linha"><b>Ocupação do hotel</b><b>${pct(n.ocupacao)}</b></div>
        <div class="barra"><span style="width:${pct(n.ocupacao)}"></span><em style="left:${pct(n.ocupacao_ano_anterior)}"></em></div>
        <p>Ano passado na mesma data, ${pct(n.ocupacao_ano_anterior)}.</p>
      </div>
      <div class="linha vendidos"><span>Quartos ${esc(categoria)} vendidos</span><b>${c.vendidos} de ${c.quartos}</b></div>
      <p class="anterior">No ano passado, ${c.vendidos_ano_anterior} de ${c.quartos}.</p>
      <details><summary>Comparar categorias</summary>${outras}</details>
      <details><summary>Concorrência (${n.concorrentes_esgotados} de ${n.concorrentes.length} esgotados)</summary>
        ${n.mediana_concorrencia == null ? "" : `<p>Preço mediano de ${real(n.mediana_concorrencia)} na categoria de entrada.</p>`}
        ${concorrentes}
      </details>
      <button class="voltar" id="voltar">Voltar ao calendário</button>
    </div>`;
  porId("voltar").onclick = () => {
    const selecionada = document.querySelector('.noite[aria-pressed="true"]');
    selecionada.focus({preventScroll:true});
    selecionada.scrollIntoView({block:"center"});
  };
}

function abrirNoite(data) {
  escolhida = data;
  indiceMes = mesesCalendario.indexOf(escolhida.slice(0,7));
  calendario();
  if (window.innerWidth <= 900) mostrarDetalhe();
  else {
    porId("tarifas").scrollIntoView({block:"start"});
    document.querySelector('.noite[aria-pressed="true"]').focus({preventScroll:true});
  }
}

function previa() {
  const verbo = { subir: "sobe", baixar: "desce", manter: "mantém" };
  porId("previa-cat").textContent = categoria;
  porId("previa").innerHTML = D.calendario.slice(0, 14).map(n => {
    const c = n.categorias[categoria];
    const occ = c.vendidos / c.quartos;
    const rotulo = `${fmt(n.data, { weekday: "long", day: "numeric", month: "long" })}: ${pct(occ)} vendido, preço ${verbo[c.acao]}, ${real(c.sugerido)}`;
    return `<button type="button" class="previa-noite ${c.acao}" data-d="${n.data}" aria-label="${esc(rotulo)}">
      <span class="previa-coluna"><span style="height:${Math.max(occ * 100, 3)}%"></span></span>
      <span class="previa-dia">${dia(n.data).getDate()}</span>
    </button>`;
  }).join("");
  porId("previa").querySelectorAll("button").forEach(b => b.onclick = () => abrirNoite(b.dataset.d));
}

function ligarLista() {
  const itens = [...porId("buracos").children];
  if (!D.buracos.length) return;
  itens.forEach((li,i) => {
    const botao = document.createElement("button");
    botao.className = "consultar";
    botao.textContent = "Ver noite";
    botao.setAttribute("aria-label", "Ver noite de " + fmt(D.buracos[i].data, { day:"numeric", month:"long" }));
    li.firstElementChild.append(botao);
    botao.onclick = () => {
      abrirNoite(D.buracos[i].data);
    };
  });
  if (itens.length <= 4) return;
  const botao = porId("mais");
  botao.hidden = false;
  botao.setAttribute("aria-controls","buracos");
  function expandir(aberto) {
    itens.slice(4).forEach(li => li.hidden = !aberto);
    botao.setAttribute("aria-expanded",String(aberto));
    botao.textContent = aberto ? "Mostrar menos" : "Ver todas as " + itens.length + " noites";
  }
  botao.onclick = () => {
    const aberto = botao.getAttribute("aria-expanded")==="true";
    expandir(!aberto);
    if (!aberto) itens[4].querySelector("button").focus();
    else porId("atencao").scrollIntoView({block:"start"});
  };
  expandir(false);
}

const secoes = [...document.querySelectorAll("main section")];
function marcarSecao() {
  const fim = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
  const atual = fim ? secoes.at(-1) : secoes.filter(s => s.getBoundingClientRect().top < 140).pop() || secoes[0];
  document.querySelectorAll("nav a").forEach(a => {
    if (a.hash === "#" + atual.id) a.setAttribute("aria-current","location");
    else a.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", marcarSecao, {passive:true});



function pace(i) {
  const nomes = D.pace.map(p => fmt(p.mes, { month: "long" }));
  if (!document.querySelector("#meses button")) botoes("meses", nomes, nomes[0], "tab", (_, j) => pace(j));
  const p = D.pace[i];
  const estreito = window.innerWidth < 600;
  const W = estreito ? 400 : 1000, H = estreito ? 300 : 320, m = { e: 44, d: 12, t: 18, b: 34 };
  const maxY = Math.max(1, ...p.ano_anterior, ...p.este_ano.filter(v => v !== null)) * 1.08;
  const x = k => m.e + (120 - k) / 120 * (W - m.e - m.d);
  const y = v => H - m.b - v / maxY * (H - m.t - m.b);
  const linha = serie => serie.map((v, j) => v === null ? null : `${x(p.recuos[j]).toFixed(1)},${y(v).toFixed(1)}`)
    .filter(Boolean).join(" ");
  let grade = "";
  for (let v = 0; v <= maxY; v += Math.ceil(maxY / 4 / 50) * 50)
    grade += `<line class="eixo" x1="${m.e}" x2="${W - m.d}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.e - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  for (const k of estreito ? [120, 60, 0] : [120, 90, 60, 30, 0])
    grade += `<text x="${x(k)}" y="${H - 10}" text-anchor="${k === 120 ? "start" : k === 0 ? "end" : "middle"}">${k === 0 ? "dia 1" : k + " dias antes"}</text>`;
  const hoje = p.dias_ate_o_mes;
  const marcaHoje = hoje >= 0 && hoje <= 120
    ? `<line class="hoje" x1="${x(hoje)}" x2="${x(hoje)}" y1="${m.t}" y2="${H - m.b}"/><text x="${x(hoje) + (hoje > 100 ? 6 : -6)}" y="${m.t - 4}" text-anchor="${hoje > 100 ? "start" : "end"}">hoje</text>` : "";
  document.getElementById("pace").innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de pace de ${nomes[i]}">${grade}${marcaHoje}` +
    `<polyline class="ly" points="${linha(p.ano_anterior)}"/><polyline class="ty" points="${linha(p.este_ano)}"/></svg>` +
    `<div class="chave"><span><i></i>Este ano, até hoje</span><span><i class="ly"></i>Ano passado</span></div>`;
  const j = p.recuos.indexOf(Math.max(hoje, 0));
  const agora = p.este_ano[j], antes = p.ano_anterior[j];
  if (agora == null || antes == null) {
    porId("pace-texto").textContent = "Sem comparação disponível para esta data.";
    return;
  }
  const dif = (agora - antes) / antes;
  document.getElementById("pace-texto").textContent =
    `Para ${nomes[i]}, o hotel vendeu ${agora} das ${p.capacidade} diárias disponíveis. Na mesma data do ano passado, eram ${antes}` +
    (antes ? ` (${dif >= 0 ? "+" : ""}${Math.round(dif * 100)}%).` : ".");
}
window.addEventListener("resize", () => {
  const i = [...document.querySelectorAll("#meses button")].findIndex(b => b.getAttribute("aria-selected") === "true");
  if (i >= 0) pace(i);
});

function buracos() {
  const el = document.getElementById("buracos");
  if (!D.buracos.length) { el.innerHTML = "<li>Nenhum buraco nas próximas três semanas.</li>"; return; }
  el.innerHTML = D.buracos.map(b => {
    const n = D.calendario.find(x => x.data === b.data);
    const mudam = Object.entries(n.categorias).filter(([, c]) => c.acao !== "manter");
    const acao = mudam.length
      ? mudam.map(([nome, c]) => `${esc(nome)} <b class="${c.acao}">${c.acao === "baixar" ? "desce" : "sobe"} para ${real(c.sugerido)}</b>`).join("<br>")
      : "Preço mantido nas três categorias";
    const motivo = (mudam.length ? mudam[0][1] : n.categorias.Standard).motivos[0];
    return `<li><span><b>${fmt(b.data, { weekday: "short", day: "numeric", month: "short" })}</b><br><span class="info">${b.antecedencia === 0 ? "hoje" : b.antecedencia === 1 ? "amanhã" : `faltam ${b.antecedencia} dias`}</span></span>` +
      `<span><span class="barra" role="img" aria-label="${pct(b.ocupacao)} vendido, ano anterior ${pct(b.ocupacao_ano_anterior)}">` +
      `<span style="width:${b.ocupacao * 100}%"></span><em style="left:${b.ocupacao_ano_anterior * 100}%"></em></span>` +
      `<span class="info">${pct(b.ocupacao)} vendido. Ano passado, ${pct(b.ocupacao_ano_anterior)}. ${b.livres} quartos livres.</span></span>` +
      `<span class="acao">${acao}<span class="info">${esc(motivo)}</span></span></li>`;
  }).join("");
}

function simulacao() {
  const s = D.simulacao;
  const central = s.cenarios.find(c => c.elasticidade === 1);
  const ganho = (central.depois - central.antes) / (central.antes + s.receita_na_carteira);
  const linhas = s.cenarios.map(c => {
    const d = c.depois - c.antes;
    const nome = { 0.6: "Baixa", 1: "Média", 1.4: "Alta" }[c.elasticidade];
    return `<tr><td>${nome}</td><td>${real(c.antes)}</td><td>${real(c.depois)}</td>` +
      `<td class="${d >= 0 ? "pos" : "neg"}">${d >= 0 ? "+" : ""}${real(d).replace("R$\u00a0-", "-R$\u00a0")}</td></tr>`;
  }).join("");
  document.getElementById("sim").innerHTML =
    `<div><p class="veredito">No cenário médio, a receita das 90 noites ${ganho >= 0 ? "sobe" : "cai"} ${Math.abs(ganho * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%.</p>` +
    `<p class="metodo">Os ${real(s.receita_na_carteira)} já vendidos entram no cálculo e não mudam. A tabela compara apenas a receita dos quartos ainda disponíveis. A simulação usa o ritmo de vendas do ano passado e considera três níveis de sensibilidade dos hóspedes ao preço.</p></div>` +
    `<table><thead><tr><th>Sensibilidade ao preço</th><th>Preço atual</th><th>Preço sugerido</th><th>Diferença</th></tr></thead><tbody>${linhas}</tbody></table>`;
  document.querySelectorAll("#sim td").forEach(td => {
    td.dataset.label = document.querySelectorAll("#sim th")[td.cellIndex].textContent;
  });
}
