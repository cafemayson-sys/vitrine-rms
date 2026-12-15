const real = v => "R$\u00a0" + Math.round(v).toLocaleString("pt-BR");
const pct = v => Math.round(v * 100) + "%";
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dia = iso => new Date(iso + "T12:00:00");
const fmt = (iso, op) => dia(iso).toLocaleDateString("pt-BR", op);
const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

let D, categoria = "Standard", escolhida = null;

fetch("dados.json").then(r => r.json()).then(dados => {
  D = dados;
  document.getElementById("hoje").textContent = fmt(D.hoje, { day: "numeric", month: "long", year: "numeric" });
  resumo();
  botoes("categorias", Object.keys(D.categorias), categoria, "radio", c => { categoria = c; calendario(); });
  escolhida = D.calendario[0].data;
  calendario();
  pace(0);
  buracos();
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
  const total = D.calendario.length * 3;
  document.getElementById("resumo").innerHTML =
    `Hoje o hotel já tem ${pct(vendidos / (D.quartos * D.calendario.length))} dos quartos das próximas 90 noites vendidos. ` +
    `Olhando noite a noite e tipo de quarto a tipo de quarto (${total} casos), o sistema sugere ` +
    `<b>subir o preço em ${sobe}</b>, <b>baixar em ${desce}</b> e manter em ${total - sobe - desce}.`;
}

function botoes(id, nomes, ativo, papel, aoEscolher) {
  const caixa = document.getElementById(id);
  const attr = papel === "radio" ? "aria-checked" : "aria-selected";
  caixa.innerHTML = nomes.map(n => `<button type="button" role="${papel === "radio" ? "radio" : "tab"}" ${attr}="${n === ativo}">${esc(n)}</button>`).join("");
  caixa.querySelectorAll("button").forEach((b, i) => b.addEventListener("click", () => {
    caixa.querySelectorAll("button").forEach(x => x.setAttribute(attr, "false"));
    b.setAttribute(attr, "true");
    aoEscolher(nomes[i], i);
  }));
}

function calendario() {
  const el = document.getElementById("calendario");
  let html = SEMANA.map(s => `<div class="dia-semana" aria-hidden="true">${s}</div>`).join("");
  let mesAtual = null;
  for (const n of D.calendario) {
    const d = dia(n.data);
    const mes = d.getMonth();
    if (mes !== mesAtual) {
      mesAtual = mes;
      html += `<div class="mes-rotulo">${fmt(n.data, { month: "long", year: "numeric" })}</div>`;
      const vazios = (d.getDay() + 6) % 7;
      html += '<div class="vazio"></div>'.repeat(vazios);
    }
    const c = n.categorias[categoria];
    const occ = c.vendidos / c.quartos;
    const classes = ["noite", c.acao, occ >= 0.85 ? "cheia" : "", n.evento || n.feriado ? "especial" : ""].join(" ");
    const rotulo = `${fmt(n.data, { weekday: "long", day: "numeric", month: "long" })}, ${categoria} ${pct(occ)} vendido, ` +
      `sugestão ${real(c.sugerido)}, ${c.acao}`;
    html += `<button type="button" class="${classes}" data-d="${n.data}" aria-pressed="${n.data === escolhida}" aria-label="${esc(rotulo)}">` +
      `<span class="enche" style="height:${Math.round(occ * 100)}%"></span>` +
      `<span class="num">${d.getDate()}<i class="marca"></i></span>` +
      `<span class="preco">${Math.round(c.sugerido)}</span></button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll(".noite").forEach(b => b.addEventListener("click", () => {
    escolhida = b.dataset.d;
    el.querySelectorAll(".noite").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    detalhe();
    if (window.innerWidth <= 900) document.getElementById("detalhe").scrollIntoView({ block: "start" });
  }));
  detalhe();
}

function detalhe() {
  const n = D.calendario.find(x => x.data === escolhida);
  const tags = [n.evento, n.feriado].filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join("");
  const abertos = n.concorrentes.filter(c => !c.esgotado).map(c => c.preco);
  const mercado = n.concorrentes_esgotados === n.concorrentes.length
    ? "Todos os 5 concorrentes esgotados."
    : `${n.concorrentes_esgotados} de 5 concorrentes esgotados. Quem vende cobra de ${real(Math.min(...abertos))} a ${real(Math.max(...abertos))} no quarto de entrada.`;
  const cats = Object.entries(n.categorias).map(([nome, c]) => {
    const preco = c.acao === "manter"
      ? `<b>${real(c.sugerido)}</b>`
      : `<s>${real(c.atual)}</s><b class="${c.acao}">${real(c.sugerido)}</b>`;
    return `<div class="cat"><div class="cat-linha"><span class="cat-nome">${esc(nome)}</span><span class="cat-preco">${preco}</span></div>` +
      `<p class="vend">${c.vendidos} de ${c.quartos} quartos vendidos. No ano passado, a esta altura: ${c.vendidos_ano_anterior}.</p>` +
      `<ul>${c.motivos.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>`;
  }).join("");
  document.getElementById("detalhe").innerHTML =
    `<h3>${fmt(n.data, { weekday: "long", day: "numeric", month: "long" })}</h3>` +
    `<p class="sub">${n.antecedencia === 0 ? "É hoje." : n.antecedencia === 1 ? "É amanhã." : `Faltam ${n.antecedencia} dias.`} O hotel tem ${pct(n.ocupacao)} vendido para esta noite. No ano passado, a esta altura, tinha ${pct(n.ocupacao_ano_anterior)}.</p>` +
    (tags ? `<div class="tags">${tags}</div>` : "") + cats + `<p class="mercado">${mercado}</p>` +
    `<button type="button" class="voltar" id="voltar">Voltar ao calendário</button>`;
  document.getElementById("voltar").addEventListener("click", () => {
    const b = document.querySelector(`.noite[data-d="${escolhida}"]`);
    b.scrollIntoView({ block: "center" });
    b.focus();
  });
}

function pace(i) {
  const nomes = D.pace.map(p => fmt(p.mes, { month: "long" }));
  if (!document.querySelector("#meses button")) botoes("meses", nomes, nomes[0], "tab", (_, j) => pace(j));
  const p = D.pace[i];
  const estreito = window.innerWidth < 600;
  const W = estreito ? 400 : 1000, H = estreito ? 300 : 320, m = { e: 44, d: 12, t: 18, b: 34 };
  const maxY = Math.max(...p.ano_anterior, ...p.este_ano.filter(v => v !== null)) * 1.08;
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
    ? `<line class="hoje" x1="${x(hoje)}" x2="${x(hoje)}" y1="${m.t}" y2="${H - m.b}"/><text x="${x(hoje) - 6}" y="${m.t - 4}" text-anchor="end">hoje</text>` : "";
  document.getElementById("pace").innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de pace de ${nomes[i]}">${grade}${marcaHoje}` +
    `<polyline class="ly" points="${linha(p.ano_anterior)}"/><polyline class="ty" points="${linha(p.este_ano)}"/></svg>` +
    `<div class="chave"><span><i></i>Este ano, até hoje</span><span><i class="ly"></i>Ano passado</span></div>`;
  const j = p.recuos.indexOf(Math.max(hoje, 0));
  const agora = p.este_ano[j], antes = p.ano_anterior[j];
  const dif = (agora - antes) / antes;
  document.getElementById("pace-texto").textContent =
    `Quantas diárias de ${nomes[i]} já estavam vendidas a cada dia antes de o mês começar. ` +
    `Linha cheia acima da tracejada quer dizer que este ano vende mais rápido. ` +
    `Hoje são ${agora} diárias vendidas, contra ${antes} no ano passado na mesma data: ${dif >= 0 ? "+" : ""}${Math.round(dif * 100)}%. ` +
    `O mês inteiro tem ${p.capacidade} diárias para vender.`;
}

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
    return `<li><span><b>${fmt(b.data, { weekday: "short", day: "numeric", month: "short" })}</b><br><span class="info">${b.antecedencia === 1 ? "amanhã" : `faltam ${b.antecedencia} dias`}</span></span>` +
      `<span><span class="barra" role="img" aria-label="${pct(b.ocupacao)} vendido, ano anterior ${pct(b.ocupacao_ano_anterior)}">` +
      `<span style="width:${b.ocupacao * 100}%"></span><em style="left:${b.ocupacao_ano_anterior * 100}%"></em></span>` +
      `<span class="info">${pct(b.ocupacao)} vendido. O traço marca o ano passado (${pct(b.ocupacao_ano_anterior)}). ${b.livres} quartos livres.</span></span>` +
      `<span class="acao">${acao}<span class="info">${esc(motivo)}</span></span></li>`;
  }).join("");
}

function simulacao() {
  const s = D.simulacao;
  const central = s.cenarios.find(c => c.elasticidade === 1);
  const ganho = (central.depois - central.antes) / (central.antes + s.receita_na_carteira);
  const linhas = s.cenarios.map(c => {
    const d = c.depois - c.antes;
    const nome = { 0.6: "Pouco", 1: "Médio", 1.4: "Muito" }[c.elasticidade];
    return `<tr><td>${nome}</td><td>${real(c.antes)}</td><td>${real(c.depois)}</td>` +
      `<td class="${d >= 0 ? "pos" : "neg"}">${d >= 0 ? "+" : ""}${real(d).replace("R$\u00a0-", "-R$\u00a0")}</td></tr>`;
  }).join("");
  document.getElementById("sim").innerHTML =
    `<div><p class="veredito">Seguir as sugestões rende ${(ganho * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% a mais na receita das 90 noites. Pequeno. É o que o número diz.</p>` +
    `<p class="metodo">Como a conta é feita: o que já foi vendido (${real(s.receita_na_carteira)}) não muda. O que falta vender segue o ritmo do ano passado, ` +
    `até acabar o quarto livre. Preço mais alto, menos gente compra; preço mais baixo, mais gente compra. ` +
    `Quanto isso pesa ninguém sabe ao certo, por isso a tabela mostra três hipóteses. O ganho é pequeno porque poucas noites ` +
    `chegam perto de lotar, e preço só rende muito quando falta quarto.</p></div>` +
    `<table><thead><tr><th>Quanto o hóspede liga para preço</th><th>Sem o sistema</th><th>Com o sistema</th><th>Diferença</th></tr></thead><tbody>${linhas}</tbody></table>`;
}
