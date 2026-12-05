import { contrato, dataHoje, diaDoMes, exibirData, vencida } from './functions/cobrancas.js';
import { prepararAlertas } from './alertas.js';
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getDatabase, ref, push, onValue, off, update, runTransaction } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyDyCmGEBYtXmlbUhjpxK9799zs1QRNHNog",
    authDomain: "matutonett.firebaseapp.com",
    databaseURL: "https://matutonett-default-rtdb.firebaseio.com",
    projectId: "matutonett",
    storageBucket: "matutonett.firebasestorage.app",
    messagingSenderId: "200313185232",
    appId: "1:200313185232:web:1f092ca06d81bfc3d94fd5"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app); 

window.clienteIdEditando = null;
let clienteAtualHistorico = null;
let edicaoMensalidade = null;
let conectado = false;
onValue(ref(db, '.info/connected'), snap => { conectado = snap.val() === true; });
let clienteParaImprimir = null;
let dadosClientes = {};
let dadosHistorico = {};
let titularPixGlobal = "MATUTONET";
let chavePixGlobal = "Não configurada";
let whatsappDonoGlobal = "";
let mostrandoAtrasados = localStorage.getItem('filtroAtrasado_MatutoNet') === 'true';
const mesesNomes = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function textoHtml(valor) {
    const elemento = document.createElement('span');
    elemento.textContent = valor ?? '';
    return elemento.innerHTML;
}

const pushDoAparelho = prepararAlertas(app, auth);
let clientesProntos = false;
let historicoPronto = false;

function extrairDataVencimento(cliente) {
    const c = contrato(cliente, dataHoje());
    if (!c) return new Date(NaN);
    const ano = Math.floor(c.inicio / 100), mes = c.inicio % 100;
    return new Date(ano, mes - 1, diaDoMes(ano, mes, c.dia));
}

const campoTel = document.getElementById('telCliente');
if(campoTel) { 
    campoTel.addEventListener('input', e => { 
        let v = e.target.value.replace(/\D/g, "").slice(0, 11); 
        if (v.length > 2) v = v.replace(/^(\d{2})(\d)/g, "($1) $2"); 
        if (v.length > 7) v = v.replace(/(\d{1})(\d{4})(\d{4})$/, "$1 $2-$3"); 
        e.target.value = v; 
    }); 
}

const campoCpf = document.getElementById('cpfCliente');
if(campoCpf) { 
    campoCpf.addEventListener('input', e => { 
        let v = e.target.value.replace(/\D/g, "").slice(0, 11); 
        if (v.length > 3) v = v.replace(/^(\d{3})(\d)/, "$1.$2"); 
        if (v.length > 6) v = v.replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3"); 
        if (v.length > 9) v = v.replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4"); 
        e.target.value = v; 
    }); 
}

const camposTexto = ['buscaCliente', 'nomeCliente', 'cpfCliente', 'telCliente', 'bairroCliente', 'cidadeCliente', 'refCliente', 'locCliente', 'vencimentoCliente', 'planoCliente', 'pausaCliente'];
function chaveRascunho(uid, id) { return 'MatutoNet.rascunho.' + uid + '.' + id; }
camposTexto.forEach(id => {
    const campo = document.getElementById(id);
    campo?.addEventListener('input', () => {
        if (auth.currentUser && !window.clienteIdEditando) localStorage.setItem(chaveRascunho(auth.currentUser.uid,id), campo.value);
    });
});
window.limparRascunhoFormulario = function() {
    camposTexto.filter(id => id !== 'buscaCliente').forEach(id => {
        if (auth.currentUser) localStorage.removeItem(chaveRascunho(auth.currentUser.uid,id));
        document.getElementById(id).value = '';
    });
    localStorage.removeItem('modalAberto_MatutoNet');
};
window.restaurarNovoCadastro = function() {
    const uid = auth.currentUser?.uid;
    camposTexto.filter(id => id !== 'buscaCliente').forEach(id => {
        document.getElementById(id).value = uid ? localStorage.getItem(chaveRascunho(uid,id)) || '' : '';
    });
};

onAuthStateChanged(auth, (user) => { 
    trancarPortasDoBanco();
    pushDoAparelho.atualizar(user);
    if (user) { 
        document.getElementById('telaLogin').style.display = 'none'; 
        document.getElementById('sistemaApp').style.display = 'block'; 
        document.getElementById('buscaCliente').value = localStorage.getItem(chaveRascunho(user.uid,'buscaCliente')) || '';
        iniciarBancoDeDados(user.uid); 
    } else { 
        document.getElementById('telaLogin').style.display = 'flex'; 
        document.getElementById('sistemaApp').style.display = 'none'; 
        trancarPortasDoBanco(); 
    } 
});

const formLogin = document.getElementById('formLogin');
if(formLogin) { 
    formLogin.addEventListener('submit', (e) => { 
        e.preventDefault(); 
        const email = document.getElementById('emailLogin').value; 
        const senha = document.getElementById('senhaLogin').value; 
        Swal.fire({ title: 'Autenticando...', didOpen: () => Swal.showLoading() }); 
        signInWithEmailAndPassword(auth, email, senha).then(() => { Swal.close(); }).catch(() => { Swal.fire('Acesso Negado!', 'E-mail ou senha incorretos.', 'error'); }); 
    }); 
}

window.sairDoSistema = function() { signOut(auth).then(() => { Swal.fire('Desconectado', 'Você saiu.', 'success'); }); };

window.recuperarSenha = async function() { 
    const { value: email } = await Swal.fire({ title: 'Recuperar Senha', input: 'email', inputPlaceholder: 'exemplo@email.com', showCancelButton: true, confirmButtonColor: '#1e3a8a', confirmButtonText: 'Enviar Link', cancelButtonText: 'Cancelar' }); 
    if (email) { 
        Swal.fire({ title: 'Enviando...', didOpen: () => Swal.showLoading() }); 
        sendPasswordResetEmail(auth, email).then(() => { Swal.fire('Sucesso!', 'Link enviado!', 'success'); }).catch(() => { Swal.fire('Erro', 'Não foi possível enviar.', 'error'); }); 
    } 
};

let refClientes, refHistorico, refConfig;

function iniciarBancoDeDados(uid) {
    try {
        refClientes = ref(db, `clientes/${uid}`); 
        refHistorico = ref(db, `historico/${uid}`); 
        refConfig = ref(db, `config/${uid}`);
        
        const falhaLeitura = () => {
            if (auth.currentUser?.uid !== uid) return;
            clientesProntos = historicoPronto = false;
            document.getElementById('resumoVencimentos').textContent = 'Não foi possível consultar os dados. Entre novamente e confira sua conexão.';
            document.getElementById('listaClientes').replaceChildren();
            document.getElementById('abrirVencidos').hidden = true;
            document.getElementById('modalHistorico').style.display = 'none';
            edicaoMensalidade = null;
        };
        onValue(refClientes, snap => { if (auth.currentUser?.uid !== uid) return; clientesProntos = true; dadosClientes = snap.val() || {}; window.renderizarClientes(); window.atualizarMiniDashboard(); }, falhaLeitura);
        onValue(refHistorico, snap => { 
            if (auth.currentUser?.uid !== uid) return;
            historicoPronto = true;
            dadosHistorico = snap.val() || {}; 
            window.renderizarClientes(); 
            window.atualizarMiniDashboard();
            if (clienteAtualHistorico && document.getElementById('modalHistorico').style.display === 'block') window.carregarMesesHistorico();
        }, falhaLeitura);
        
        onValue(refConfig, snap => {
            if (auth.currentUser?.uid !== uid) return;
            try {
                const config = snap.val() || {}; 
                chavePixGlobal = config.chavePix || ""; 
                whatsappDonoGlobal = config.whatsappDono || ""; 
                titularPixGlobal = config.nomeTitularPix || "MATUTONET"; 
                
                const campoPix = document.getElementById('chavePixConfig');
                if(campoPix) campoPix.value = chavePixGlobal; 
                
                const campoWhats = document.getElementById('whatsappDonoConfig');
                if(campoWhats) campoWhats.value = whatsappDonoGlobal;

                const campoTitular = document.getElementById('nomeTitularPixConfig');
                if(campoTitular) campoTitular.value = titularPixGlobal;
            } catch(erroInterno) {
                console.error("Erro interno ao ler config:", erroInterno);
            }
        });
    } catch (e) {
        console.error("Erro no DB:", e);
    }
}

function trancarPortasDoBanco() { 
    chavePixGlobal = whatsappDonoGlobal = '';
    titularPixGlobal = 'MATUTONET';
    clienteAtualHistorico = clienteParaImprimir = edicaoMensalidade = window.clienteIdEditando = null;
    window.cobrancaLoteAtiva = false;
    window.filaCobrancaLote = [];
    document.querySelectorAll('.modal').forEach(modal => modal.style.display = 'none');
    clientesProntos = historicoPronto = false;
    document.getElementById('resumoVencimentos').textContent = 'Consultando vencimentos…';
    document.getElementById('abrirVencidos').hidden = true;
    document.getElementById('listaClientes').replaceChildren();
    dadosClientes = {}; 
    dadosHistorico = {}; 
    if(refClientes) off(refClientes); 
    if(refHistorico) off(refHistorico); 
    if(refConfig) off(refConfig); 
}

// ==== FUNÇÃO DE SALVAR BLINDADA CONTRA ERROS ====
window.salvarConfiguracoes = function(e) { 
    e.preventDefault(); 
    try {
        if (!auth.currentUser) {
            Swal.fire('Aviso', 'Você precisa estar logado para salvar.', 'warning');
            return;
        }

        const campoPix = document.getElementById('chavePixConfig');
        const campoTitular = document.getElementById('nomeTitularPixConfig');
        const campoWpp = document.getElementById('whatsappDonoConfig');

        // Se o sistema não achar os campos na tela, ele avisa (Erro do HTML)
        if (!campoPix || !campoWpp) {
            Swal.fire('Erro', 'Os campos de preenchimento não foram encontrados na tela. Verifique o código HTML.', 'error');
            return;
        }

        const chavePixValor = campoPix.value.trim();
        const titularValor = campoTitular ? campoTitular.value.trim() : "MATUTONET";
        const zapValor = campoWpp.value.replace(/\D/g, '');

        Swal.fire({ title: 'Salvando...', didOpen: () => Swal.showLoading() }); 

        update(refConfig, { 
            chavePix: chavePixValor, 
            nomeTitularPix: titularValor,
            whatsappDono: zapValor
        }).then(() => { 
            Swal.fire('OK!', 'Configurações de PIX salvas com sucesso.', 'success'); 
            window.fecharModalConfig(); 
        }).catch(errFirebase => {
            // Se o Banco de Dados barrar a gravação (Sem internet ou permissão), ele avisa!
            Swal.fire('Erro no Banco de Dados', 'Falha ao salvar as informações: ' + errFirebase.message, 'error');
        }); 

    } catch(erroGeral) {
        Swal.fire('Erro no Sistema', 'Ocorreu um erro ao processar o salvamento: ' + erroGeral.message, 'error');
    }
};

window.atualizarMiniDashboard = function() { 
    try {
        const hoje = dataHoje(); const m = Math.floor(hoje / 100) % 100; const a = Math.floor(hoje / 10000); let prev = 0, rec = 0; 
        Object.keys(dadosClientes).forEach(id => { 
            if (contrato(dadosClientes[id], hoje)?.inicio > a * 100 + m) return;
            const vPlano = parseFloat(dadosClientes[id].plano) || 0; prev += vPlano; 
            if (dadosHistorico[id]?.[a]?.[m] === 'pago') rec += vPlano; 
        }); 
        document.getElementById('resumoPrevisao').innerText = `R$ ${prev.toFixed(2)}`; 
        document.getElementById('resumoRecebido').innerText = `R$ ${rec.toFixed(2)}`; 
        document.getElementById('resumoAberto').innerText = `R$ ${(prev - rec > 0 ? prev - rec : 0).toFixed(2)}`; 
    } catch (e) { console.error("Erro no dash:", e); }
};

const formNovoCliente = document.getElementById('formNovoCliente');
if(formNovoCliente) {
    formNovoCliente.addEventListener('submit', function(e) { 
        e.preventDefault(); 
        try {
            const hoje = new Date(); 
            const cData = { 
                nome: document.getElementById('nomeCliente').value.trim(), 
                cpf: document.getElementById('cpfCliente').value, 
                telefone: document.getElementById('telCliente').value, 
                bairro: document.getElementById('bairroCliente').value, 
                cidade: document.getElementById('cidadeCliente').value, 
                referencia: document.getElementById('refCliente').value || "", 
                localizacao: document.getElementById('locCliente').value || "", 
                vencimento: document.getElementById('vencimentoCliente').value, 
                plano: parseFloat(document.getElementById('planoCliente').value) || 0, 
                pausaCobranca: document.getElementById('pausaCliente').value || "", 
                mesCadastro: dadosClientes[window.clienteIdEditando]?.mesCadastro || hoje.getMonth() + 1, 
                anoCadastro: dadosClientes[window.clienteIdEditando]?.anoCadastro || hoje.getFullYear() 
            }; 
            
            const acao = window.clienteIdEditando ? update(ref(db, `clientes/${auth.currentUser.uid}/${window.clienteIdEditando}`), cData) : push(refClientes, cData); 
            acao.then(() => { 
                Swal.fire('Sucesso!', 'Salvo com sucesso.', 'success'); 
                window.fecharModalCliente(); 
                window.limparRascunhoFormulario(); 
            }).catch(() => { Swal.fire('Erro!', 'Problema de conexão.', 'error'); });
        } catch(error) { Swal.fire('Erro!', 'Preencha todos os campos.', 'error'); }
    });
}

window.editarCliente = id => { 
    const d = dadosClientes[id]; 
    if(!d) return;
    window.clienteIdEditando = id; 
    document.getElementById('nomeCliente').value = d.nome || ""; 
    document.getElementById('cpfCliente').value = d.cpf || ""; 
    document.getElementById('telCliente').value = d.telefone || ""; 
    document.getElementById('bairroCliente').value = d.bairro || ""; 
    document.getElementById('cidadeCliente').value = d.cidade || ""; 
    document.getElementById('refCliente').value = d.referencia || ""; 
    document.getElementById('locCliente').value = d.localizacao || ""; 
    
    let dataFormatada = "";
    if (d.vencimento) {
        if (String(d.vencimento).includes('-')) {
            dataFormatada = d.vencimento;
        } else {
            let dataV = extrairDataVencimento(d);
            if(dataV && !isNaN(dataV)) { dataFormatada = dataV.toISOString().split('T')[0]; }
        }
    }
    document.getElementById('vencimentoCliente').value = dataFormatada;
    document.getElementById('planoCliente').value = d.plano || ""; 
    document.getElementById('pausaCliente').value = d.pausaCobranca || "";
    document.getElementById('tituloModalCliente').innerText = "Editar Cliente"; 
    document.getElementById('modalCliente').style.display = 'block'; 
};

window.excluirRegistro = (id) => {
    const uid = auth.currentUser?.uid; 
    Swal.fire({ title: 'Apagar?', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Sim' }).then(async r => { 
        if(r.isConfirmed && uid && uid === auth.currentUser?.uid) {
            try {
                await update(ref(db), {[`clientes/${uid}/${id}`]: null, [`historico/${uid}/${id}`]: null});
                Swal.fire('Removido');
            } catch { Swal.fire('Exclusão não confirmada', 'Tente novamente após verificar sua conexão.', 'error'); } 
        } 
    }); 
};

window.filtrarAtrasados = function() { 
    mostrandoAtrasados = !mostrandoAtrasados; 
    localStorage.setItem('filtroAtrasado_MatutoNet', mostrandoAtrasados); 
    window.renderizarClientes(); 
};

// === RENDERIZAÇÃO INTELIGENTE ===
window.renderizarClientes = function() { 
    try {
        const lista = document.getElementById('listaClientes'); 
        if(!lista) return;
        lista.innerHTML = ""; 
        const tBusca = (document.getElementById('buscaCliente')?.value || "").toLowerCase().trim(); 
        
        const btnFiltro = document.getElementById('btnFiltroAtrasados'); 
        if(btnFiltro) { 
            if(mostrandoAtrasados) { 
                btnFiltro.innerHTML = '<i class="fas fa-users"></i> Ver Todos'; btnFiltro.style.background = '#f59e0b'; 
            } else { 
                btnFiltro.innerHTML = '<i class="fas fa-exclamation-circle"></i> Ver Atrasados'; btnFiltro.style.background = '#ef4444'; 
            } 
        } 
        
        if (!clientesProntos || !historicoPronto) return;
        const data = dataHoje();
        const dividas = new Map();
        for (const [id, cliente] of Object.entries(dadosClientes)) {
            const primeira = vencida(cliente, dadosHistorico[id], data);
            if (primeira) dividas.set(id, primeira);
        }
        const total = dividas.size;
        document.getElementById('resumoVencimentos').textContent = total === 0
            ? 'Nenhum cliente com mensalidade vencida.'
            : total === 1 ? '1 cliente com mensalidade vencida.' : total + ' clientes com mensalidades vencidas.';
        document.getElementById('abrirVencidos').hidden = !total;

        Object.keys(dadosClientes).forEach(id => { 
            const d = dadosClientes[id]; 
            if(!d) return;

            const atrasado = dividas.get(id);
            const vDia = contrato(d, data)?.dia || 'a confirmar';

            let emPausa = false;
            let dataPausaFormatada = "";
            if (d.pausaCobranca) {
                if (Number(String(d.pausaCobranca).replaceAll('-', '')) >= data) {
                    emPausa = true;
                    dataPausaFormatada = d.pausaCobranca.split('-').reverse().join('/');
                }
            }

            let nCliente = (d.nome || "").toLowerCase();
            let cCliente = (d.cpf || "");
            if(mostrandoAtrasados && !atrasado) return; 
            if(tBusca && !nCliente.includes(tBusca) && !cCliente.includes(tBusca)) return; 
            
            const w = (d.telefone || "").replace(/\D/g, ''); 
            let bdg = '';
            if (emPausa) {
                bdg = `<span style="background:#8b5cf6; color:white; padding:4px 8px; border-radius:12px; font-size:11px; font-weight:bold;">⏸️ PAUSA: ${dataPausaFormatada}</span>`;
            } else {
                bdg = vDia === 'a confirmar' ? '<span>Conferir vencimento</span>' : atrasado ? '<span style="background:#ef4444; color:white; padding:4px 8px; border-radius:12px; font-size:11px; font-weight:bold;">⚠️ ATRASADO</span>' : '<span style="color: #10b981; font-weight: bold; font-size: 13px;">✅ EM DIA</span>';
            }

            const nExibicao = textoHtml(d.nome || "Cliente sem Nome");

            lista.innerHTML += ` 
                <div class="card-cliente" style="background:white; padding:20px; border-radius:10px; box-shadow:0 4px 8px rgba(0,0,0,0.08); border-left:6px solid ${emPausa ? '#8b5cf6' : (atrasado ? '#ef4444' : '#3b82f6')}; margin-bottom:15px;"> 
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <h3 style="margin:0; font-size:16px; color:#1e3a8a;">${nExibicao}</h3>
                            <p style="margin: 5px 0 0 0; font-size: 13px; color: #6b7280; font-weight: 500;">📅 Vencimento: <strong style="color: #374151;">${atrasado ? exibirData(atrasado) : 'Dia ' + vDia}</strong></p>
                        </div>
                        <div>${bdg}${atrasado ? `<button type="button" onclick="window.abrirModalHistorico('${id}', true)" style="display:block;margin-top:8px">Registrar pagamento</button>` : ''}</div>
                    </div> 
                    <div style="display:flex; gap:10px; margin-top:15px;"> 
                        <a href="https://wa.me/55${w}" target="_blank" style="flex:1; background:#25D366; color:white; text-align:center; padding:10px; border-radius:6px; text-decoration:none; font-weight:bold; font-size:14px;"><i class="fab fa-whatsapp"></i> Zap</a> 
                        <button onclick="window.prepararCobrancaManual('${id}')" style="flex:1; background:#3b82f6; color:white; border:none; padding:10px; border-radius:6px; cursor:pointer; font-weight:bold; font-size:14px;"><i class="fas fa-hand-holding-usd"></i> Cobrar</button>
                        <button onclick="window.toggleDetalhes('${id}')" style="flex:1; background:#f3f4f6; color:#374151; border:1px solid #d1d5db; padding:10px; border-radius:6px; cursor:pointer; font-weight:bold; font-size:14px;"><i class="fas fa-id-card"></i> Dados</button> 
                    </div> 
                    <div id="detalhes-${id}" style="display:none; background:#f8fafc; padding:15px; margin-top:15px; border-radius:8px; border:1px solid #e2e8f0; font-size:14px;"> 
                        <p><strong>Plano:</strong> R$ ${parseFloat(d.plano || 0).toFixed(2)}</p> 
                        <p><strong>Endereço:</strong> ${textoHtml(d.bairro || "")}, ${textoHtml(d.cidade || "")}</p> 
                        <div style="display:flex; gap:10px; margin-top: 15px;"> 
                            <button onclick="window.abrirModalHistorico('${id}')" style="flex: 1; background: #1e3a8a; color: white; border: none; padding: 10px; border-radius: 6px; cursor: pointer; font-weight: bold;"><i class="fas fa-calendar-alt"></i> Controle</button> 
                            <button onclick="window.abrirModalImpressao('${id}')" style="flex: 1; background: #8b5cf6; color: white; border: none; padding: 10px; border-radius: 6px; cursor: pointer; font-weight: bold;"><i class="fas fa-print"></i> Carnê / Foto</button> 
                        </div> 
                        <div style="margin-top:15px; display:flex; gap:10px;"> 
                            <button onclick="window.editarCliente('${id}')" style="flex:1; background:#f59e0b; color:white; border:none; padding:10px; border-radius:6px; cursor:pointer; font-weight:bold;"><i class="fas fa-pen"></i> Editar</button> 
                            <button onclick="window.excluirRegistro('${id}')" style="flex:1; background:#ef4444; color:white; border:none; padding:10px; border-radius:6px; cursor:pointer; font-weight:bold;"><i class="fas fa-trash"></i> Apagar</button> 
                        </div> 
                    </div> 
                </div>`; 
        }); 
    } catch(e) { console.error("Erro renderizando:", e); }
};

window.toggleDetalhes = id => { 
    const e = document.getElementById(`detalhes-${id}`); 
    if(e) e.style.display = e.style.display === "block" ? "none" : "block"; 
};

function calcularCRC16(payload) { 
    let crc = 0xFFFF; 
    for (let i = 0; i < payload.length; i++) { 
        crc ^= (payload.charCodeAt(i) << 8); 
        for (let j = 0; j < 8; j++) { 
            if ((crc & 0x8000) > 0) crc = (crc << 1) ^ 0x1021; else crc = crc << 1; 
        } 
    } 
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0'); 
}

function gerarPayloadPix(chave, valor) { 
    let c = chave.trim();
    if (c.startsWith('000201')) return c; 
    if (!c.includes('@') && !(c.length === 36 && c.includes('-'))) {
        let numeros = c.replace(/\D/g, '');
        if (numeros.length === 11) { c = (c.includes('(') || c.includes('-') || c.includes(' ')) ? "+55" + numeros : numeros; }
        else if (numeros.length === 14) { c = numeros; }
        else if (numeros.length > 11 && numeros.startsWith('55')) { c = "+" + numeros; }
        else { c = numeros; }
    }
    let merchantAccountInfo = `0014br.gov.bcb.pix01${c.length.toString().padStart(2, '0')}${c}`;
    let payload = `00020126${merchantAccountInfo.length.toString().padStart(2, '0')}${merchantAccountInfo}520400005303986`;
    if (valor && parseFloat(valor) > 0) {
        let v = parseFloat(valor).toFixed(2);
        payload += `54${v.length.toString().padStart(2, '0')}${v}`;
    }
    
    // Garantindo que a variavel não vai quebrar se estiver vazia
    let titularSeguro = titularPixGlobal || "MATUTONET";
    let nomeTratado = titularSeguro.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").substring(0, 25).trim().toUpperCase();
    if(!nomeTratado) nomeTratado = "MATUTONET";
    
    let lenNomeTratado = nomeTratado.length.toString().padStart(2, '0');
    payload += `5802BR59${lenNomeTratado}${nomeTratado}6007SURUBIM62070503***6304`;
    return payload + calcularCRC16(payload);
}

window.abrirModalImpressao = function(id) { 
    clienteParaImprimir = id; 
    document.getElementById('modalImprimir').style.display = 'block'; 
    preencherAnos(document.getElementById('printAno'), id, Math.floor(dataHoje() / 10000)); 
};

function criarHTMLFatura(d, m, a) { 
    const diaFatura = diaDoMes(a, m, contrato(d, dataHoje())?.dia);
    const dataVenc = `${String(diaFatura).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`; 
    const payloadValido = gerarPayloadPix(chavePixGlobal, d.plano); 
    const urlQRCode = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(payloadValido)}`; 
    
    const whatsProvedor = whatsappDonoGlobal.length >= 10 ? `(${whatsappDonoGlobal.substring(0,2)}) ${whatsappDonoGlobal.substring(2,7)}-${whatsappDonoGlobal.substring(7,11)}` : 'Não informado';
    const titularSeguro = titularPixGlobal || "MATUTONET";

    return `
    <div class="fatura-print" style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px; font-family: 'Segoe UI', Arial, sans-serif; color: #374151; display: flex; flex-direction: column; justify-content: space-between; margin-bottom: 20px; page-break-inside: avoid; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); background: #ffffff;">

        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 12px;">
            <div>
                <h1 style="color: #1e3a8a; margin: 0; font-size: 22px; letter-spacing: -0.5px;">📡 MatutoNet</h1>
                <p style="margin: 3px 0 0 0; font-size: 10px; color: #6b7280; font-weight: bold;">PROVEDOR DE INTERNET</p>
                <p style="margin: 2px 0 0 0; font-size: 10px; color: #6b7280;">Surubim - PE | Suporte: ${whatsProvedor}</p>
            </div>
            <div style="text-align: right;">
                <h2 style="margin: 0; color: #1e3a8a; font-size: 16px; font-weight: 800; background: #e0e7ff; padding: 4px 10px; border-radius: 6px; display: inline-block;">FATURA MENSAL</h2>
                <p style="margin: 5px 0 0 0; font-size: 11px; color: #4b5563;">Ref: <strong>${mesesNomes[m-1].toUpperCase()} / ${a}</strong></p>
            </div>
        </div>

        <div style="display: flex; justify-content: space-between; gap: 15px; margin-bottom: 12px;">
            <div style="flex: 1; background: #f9fafb; padding: 10px; border-radius: 8px; border: 1px solid #f3f4f6;">
                <p style="margin: 0 0 4px 0; font-size: 10px; color: #6b7280; font-weight: bold; text-transform: uppercase;">Dados do Cliente (Sacado)</p>
                <p style="margin: 0; font-size: 12px; color: #111827; font-weight: bold;">${textoHtml(d.nome.toUpperCase())}</p>
                <p style="margin: 2px 0 0 0; font-size: 11px; color: #4b5563;">CPF: ${textoHtml(d.cpf)}</p>
                <p style="margin: 2px 0 0 0; font-size: 11px; color: #4b5563;">${textoHtml(d.bairro)}, ${textoHtml(d.cidade)}</p>
            </div>
            <div style="width: 130px; display: flex; flex-direction: column; gap: 8px;">
                <div style="background: #fef2f2; padding: 8px; border-radius: 8px; border: 1px solid #fee2e2; text-align: center;">
                    <p style="margin: 0; font-size: 9px; color: #991b1b; font-weight: bold; text-transform: uppercase;">Vencimento</p>
                    <p style="margin: 2px 0 0 0; font-size: 14px; color: #ef4444; font-weight: 900;">${dataVenc}</p>
                </div>
                <div style="background: #f0fdfa; padding: 8px; border-radius: 8px; border: 1px solid #ccfbf1; text-align: center;">
                    <p style="margin: 0; font-size: 9px; color: #0f766e; font-weight: bold; text-transform: uppercase;">Valor a Pagar</p>
                    <p style="margin: 2px 0 0 0; font-size: 14px; color: #0d9488; font-weight: 900;">R$ ${parseFloat(d.plano).toFixed(2)}</p>
                </div>
            </div>
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; border: 2px solid #10b981; padding: 12px; border-radius: 10px; background: #f0fdf4;">
            <div style="flex: 1; padding-right: 15px;">
                <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
                    <span style="background: #10b981; color: white; font-size: 10px; font-weight: bold; padding: 3px 8px; border-radius: 4px;">PAGAMENTO VIA PIX</span>
                </div>
                <p style="font-size: 11px; margin: 0 0 2px 0; color: #166534;"><strong>Titular:</strong> ${textoHtml(titularSeguro)}</p>
                <p style="font-size: 11px; margin: 0 0 4px 0; color: #166534;"><strong>Chave PIX:</strong> ${textoHtml(chavePixGlobal || "Não configurada")}</p>
                <div style="background: white; border: 1px solid #bbf7d0; padding: 4px; border-radius: 4px; margin-top: 4px; font-size: 9px; color: #15803d; word-break: break-all; max-height: 28px; overflow: hidden; font-family: monospace;">
                    ${textoHtml(payloadValido)}
                </div>
            </div>
            <div style="background: white; padding: 4px; border-radius: 8px; border: 1px solid #10b981; box-shadow: 0 2px 4px rgba(16, 185, 129, 0.2);">
                <img crossorigin="anonymous" src="${urlQRCode}" alt="QR Code PIX" style="width: 75px; height: 75px; display: block;">
            </div>
        </div>
    </div>
    `; 
}

window.gerarEImprimirFaturas = function() { 
    const d = dadosClientes[clienteParaImprimir]; 
    const mEscolha = parseInt(document.getElementById('printMes').value); 
    const a = document.getElementById('printAno').value; 
    const area = document.createElement('div'); 
    area.id = 'areaImpressaoTemp'; 
    document.body.appendChild(area); 
    const meses = mEscolha === 0 ? [1,2,3,4,5,6,7,8,9,10,11,12] : [mEscolha]; 
    meses.forEach(m => area.innerHTML += criarHTMLFatura(d, m, a)); 
    window.fecharModalImprimir(); 
    document.getElementById('sistemaApp').style.display = 'none'; 
    window.print(); 
    setTimeout(() => { document.getElementById('sistemaApp').style.display = 'block'; document.body.removeChild(area); }, 500); 
};

window.compartilharFatura = function() { 
    const d = dadosClientes[clienteParaImprimir]; 
    const mEscolha = parseInt(document.getElementById('printMes').value); 
    const a = document.getElementById('printAno').value; 
    const molde = document.createElement('div'); 
    molde.style.position = 'absolute'; molde.style.left = '-9999px'; molde.style.width = '650px'; 
    document.body.appendChild(molde); 
    const meses = mEscolha === 0 ? [1,2,3,4,5,6,7,8,9,10,11,12] : [mEscolha]; 
    meses.forEach(m => molde.innerHTML += criarHTMLFatura(d, m, a)); 
    
    const payloadValido = gerarPayloadPix(chavePixGlobal, d.plano); 
    const titularSeguro = titularPixGlobal || "MATUTONET";
    
    // MENSAGEM LIMPA: PIX Removido daqui
    const textoMensagem = `Olá *${(d.nome||"").split(' ')[0]}*, tudo bem?\nSua fatura da *MatutoNet* já está disponível!\n\nValor: *R$ ${parseFloat(d.plano||0).toFixed(2)}*\n\n*Dados para Pagamento:*\nRecebedor: *${titularSeguro}*\nChave PIX: ${chavePixGlobal}\n\nO Código PIX Copia e Cola será enviado logo abaixo! 👇`; 
    
    Swal.fire({ title: 'Gerando Imagem...', didOpen: () => Swal.showLoading() }); 
    const escalaAjustada = meses.length > 1 ? 1 : 1.5; 
    html2canvas(molde, { scale: escalaAjustada, useCORS: true, logging: false }).then(canvas => { 
        document.body.removeChild(molde); 
        canvas.toBlob(async function(blob) { 
            const file = new File([blob], `Fatura_${(d.nome||"").replace(/\s+/g, '_')}.png`, { type: 'image/png' }); 
            if (navigator.share) { 
                try { 
                    await navigator.share({ title: 'Fatura MatutoNet', text: textoMensagem, files: [file] }); 
                    window.fecharModalImprimir(); 
                    
                    // Mostra o botão para copiar só o PIX após compartilhar a foto
                    Swal.fire({ 
                        title: 'Enviado!', 
                        html: `Agora copie o código abaixo para mandar solto no WhatsApp:<br><br>
                        <textarea id="codigoPixUnico" style="width: 100%; height: 60px; padding: 10px; border-radius: 6px; border: 1px solid #ccc; font-size: 11px; margin-bottom: 10px;" readonly>${textoHtml(payloadValido)}</textarea>`, 
                        showConfirmButton: true, 
                        confirmButtonText: '<i class="fas fa-copy"></i> Copiar SÓ O PIX', 
                        confirmButtonColor: '#10b981' 
                    }).then(async (res) => { 
                        if(res.isConfirmed) { 
                            await navigator.clipboard.writeText(payloadValido); 
                            Swal.fire({title: 'Copiado!', text: 'Vá lá no WhatsApp e cole no campo de mensagem!', icon: 'success', timer: 2500, showConfirmButton: false}); 
                        }
                    }).catch(() => mostrarFallback(canvas.toDataURL('image/png'), textoMensagem, payloadValido));
                } catch (err) { mostrarFallback(canvas.toDataURL('image/png'), textoMensagem, payloadValido); } 
            } else { mostrarFallback(canvas.toDataURL('image/png'), textoMensagem, payloadValido); } 
        }, 'image/png'); 
    }); 
};

function mostrarFallback(imgData, texto, pix) { 
    window.fecharModalImprimir(); 
    Swal.fire({ title: 'Fatura Pronta!', html: `<p style="font-size: 13px; margin-bottom: 5px;">1️⃣ Segure a imagem para <b>Salvar</b> ou <b>Copiar</b>.</p><div style="max-height:200px; overflow-y:auto; border:1px solid #ccc; border-radius:8px; margin-bottom: 15px;"><img src="${imgData}" style="width: 100%;"></div><p style="font-size: 13px; text-align: left; margin-bottom: 5px;">2️⃣ <b>Mensagem ao cliente:</b></p><textarea id="textoMsg" style="width: 100%; height: 60px; padding: 5px; border-radius: 6px; border: 1px solid #ccc; font-size: 12px; margin-bottom: 5px;" readonly>${textoHtml(texto)}</textarea><button onclick="window.copiarTextoZap('textoMsg')" style="background: #3b82f6; color: white; padding: 8px; border: none; border-radius: 6px; cursor: pointer; width: 100%; font-weight: bold; margin-bottom: 15px;">Copiar Mensagem</button><p style="font-size: 13px; text-align: left; margin-bottom: 5px;">3️⃣ <b>Código PIX (Para mandar sozinho):</b></p><textarea id="textoPix" style="width: 100%; height: 60px; padding: 5px; border-radius: 6px; border: 1px solid #ccc; font-size: 12px; margin-bottom: 5px;" readonly>${textoHtml(pix)}</textarea><button onclick="window.copiarTextoZap('textoPix')" style="background: #10b981; color: white; padding: 8px; border: none; border-radius: 6px; cursor: pointer; width: 100%; font-weight: bold;">Copiar SÓ O PIX</button>`, showConfirmButton: true, confirmButtonText: 'Fechar e Voltar' }); 
}

window.copiarTextoZap = function(idCampo) { document.getElementById(idCampo).select(); document.execCommand("copy"); Swal.fire({ title: 'Copiado!', text: 'Vá no WhatsApp e cole na conversa.', icon: 'success', timer: 2000, showConfirmButton: false }); }

function preencherAnos(elemento, id, selecionado) {
    const anoHoje = Math.floor(dataHoje() / 10000);
    const inicio = contrato(dadosClientes[id], dataHoje())?.inicio;
    const registrados = Object.keys(dadosHistorico[id] || {}).map(Number).filter(a => Number.isInteger(a) && a >= 1900 && a <= 9999);
    const primeiro = Math.min(anoHoje, inicio ? Math.floor(inicio / 100) : anoHoje, ...registrados);
    const ultimo = Math.max(anoHoje + 3, selecionado, inicio ? Math.floor(inicio / 100) : anoHoje, ...registrados);
    elemento.replaceChildren();
    for (let a = primeiro; a <= ultimo; a++) elemento.add(new Option(String(a), String(a)));
    elemento.value = String(selecionado);
}

window.abrirModalHistorico = function(id, receber = false) {
    const cliente = dadosClientes[id];
    if (!cliente || !historicoPronto) return;
    const divida = vencida(cliente, dadosHistorico[id]);
    const ano = Math.floor((divida || dataHoje()) / 10000);
    clienteAtualHistorico = id;
    edicaoMensalidade = null;
    document.getElementById('nomeClienteHistorico').innerText = cliente.nome;
    document.getElementById('modalHistorico').style.display = 'block';
    document.getElementById('editarMensalidade').hidden = true;
    document.getElementById('avisoPagamento').textContent = '';
    preencherAnos(document.getElementById('filtroAno'), id, ano);
    window.carregarMesesHistorico();
    if (receber && divida) selecionarMes(Math.floor(divida / 100) % 100, 'pago');
};

function selecionarMes(mes, escolha) {
    const ano = Number(document.getElementById('filtroAno').value);
    const id = clienteAtualHistorico;
    edicaoMensalidade = {uid: auth.currentUser.uid, id, ano, mes, anterior: dadosHistorico[id]?.[ano]?.[mes] ?? null};
    document.getElementById('competenciaPagamento').textContent = mesesNomes[mes - 1] + '/' + ano;
    document.getElementById('novoStatusMes').value = escolha;
    document.getElementById('editarMensalidade').hidden = false;
    document.getElementById('confirmarStatus').disabled = false;
    document.getElementById('avisoPagamento').textContent = '';
    document.getElementById('confirmarStatus').focus();
}

window.carregarMesesHistorico = function() {
    const ano = Number(document.getElementById('filtroAno').value);
    const g = document.getElementById('gridMeses');
    g.replaceChildren();
    const hoje = dataHoje();
    const c = contrato(dadosClientes[clienteAtualHistorico], hoje);
    const anoHistorico = dadosHistorico[clienteAtualHistorico]?.[ano] || {};
    mesesNomes.forEach((nome, i) => {
        const mes = i + 1, periodo = ano * 100 + mes;
        const salvo = anoHistorico[mes];
        if ((!c || periodo < c.inicio) && !salvo) { g.append(document.createElement('span')); return; }
        const expirou = c && periodo * 100 + diaDoMes(ano, mes, c.dia) < hoje;
        const status = salvo === 'pago' ? 'pago' : expirou || salvo === 'atrasado' ? 'atrasado' : 'pendente';
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn-mes status-' + status;
        botao.textContent = nome + ' · ' + status.toUpperCase();
        botao.onclick = () => selecionarMes(mes, status === 'atrasado' ? 'pago' : status);
        g.append(botao);
    });
};

document.getElementById('filtroAno').onchange = () => {
    edicaoMensalidade = null;
    document.getElementById('editarMensalidade').hidden = true;
    document.getElementById('avisoPagamento').textContent = '';
    window.carregarMesesHistorico();
};

document.getElementById('confirmarStatus').onclick = async function() {
    const alvo = edicaoMensalidade;
    const status = document.getElementById('novoStatusMes').value;
    const aviso = document.getElementById('avisoPagamento');
    if (!alvo || alvo.uid !== auth.currentUser?.uid || !dadosClientes[alvo.id] || this.disabled || !['pago','pendente','atrasado'].includes(status)) return;
    if (!conectado) { aviso.textContent = 'Sem conexão com o banco. Reconecte e tente novamente.'; return; }
    this.disabled = true;
    aviso.textContent = 'Aguardando confirmação do banco…';
    try {
        const destino = ref(db, `historico/${alvo.uid}/${alvo.id}/${alvo.ano}/${alvo.mes}`);
        const resultado = await runTransaction(destino, atual => atual === alvo.anterior || atual === status ? status : undefined, {applyLocally:false});
        if (alvo !== edicaoMensalidade) return;
        if (!resultado.committed) {
            aviso.textContent = 'Esta mensalidade mudou em outro aparelho. Selecione o mês novamente.';
            document.getElementById('editarMensalidade').hidden = true;
            return;
        }
        document.getElementById('editarMensalidade').hidden = true;
        const restante = vencida(dadosClientes[alvo.id], dadosHistorico[alvo.id]);
        const periodo = mesesNomes[alvo.mes - 1] + '/' + alvo.ano;
        aviso.textContent = (status === 'pago' ? 'Pagamento confirmado de ' : 'Status salvo para ') + periodo + '. ' +
            (restante ? 'Mensalidade em aberto com vencimento em ' + exibirData(restante) + '.' : 'Nenhuma mensalidade vencida para cobrança.');
    } catch {
        if (alvo === edicaoMensalidade) aviso.textContent = 'O banco não confirmou a alteração. Confira sua conexão e tente novamente.';
    } finally {
        if (alvo === edicaoMensalidade) this.disabled = false;
    }
};

// =====================================================
// COBRANÇA EM LOTE
// Dia 1 a 10 / Dia 11 a 20 / Dia 21 a 30
// =====================================================

window.filaCobrancaLote = [];
window.indiceCobrancaLote = 0;
window.cobrancaLoteAtiva = false;

window.filtrarLote = function(lote) {
    try {
        let inicio = 0;
        let fim = 0;

        if (lote === 10) {
            inicio = 1;
            fim = 10;
        } else if (lote === 20) {
            inicio = 11;
            fim = 20;
        } else if (lote === 30) {
            inicio = 21;
            fim = 31;
        } else {
            return;
        }

        if (!auth.currentUser) {
            Swal.fire(
                'Atenção',
                'Você precisa estar logado para fazer cobranças.',
                'warning'
            );
            return;
        }

        const hoje = dataHoje();
        const mesAtual = Math.floor(hoje / 100) % 100;
        const anoAtual = Math.floor(hoje / 10000);

        const clientesDoLote = [];

        Object.keys(dadosClientes).forEach(id => {
            const cliente = dadosClientes[id];

            if (!cliente) return;

            // Pega o dia de vencimento
            const dataVencimento = extrairDataVencimento(cliente);
            if (!Number.isFinite(+dataVencimento) || dataVencimento > new Date(anoAtual, mesAtual, 0)) return;
            const diaVencimento = diaDoMes(anoAtual, mesAtual, contrato(cliente, dataHoje()).dia);

            // Verifica se está dentro do grupo
            if (diaVencimento < inicio || diaVencimento > fim) {
                return;
            }

            // Não cobrar cliente pausado
            if (cliente.pausaCobranca) {
                const dataPausa = Number(String(cliente.pausaCobranca).replaceAll('-', ''));

                if (dataPausa >= hoje) {
                    return;
                }
            }

            // Não cobrar cliente que já pagou o mês
            const statusMes =
                dadosHistorico[id]?.[anoAtual]?.[mesAtual] || 'pendente';

            if (statusMes === 'pago') {
                return;
            }

            // Verifica telefone
            const telefone = (cliente.telefone || "")
                .replace(/\D/g, '');

            if (telefone.length < 10) {
                return;
            }

            clientesDoLote.push(id);
        });

        // Nenhum cliente encontrado
        if (clientesDoLote.length === 0) {
            Swal.fire({
                title: 'Nenhuma cobrança',
                text: `Não existem clientes disponíveis para cobrança com vencimento entre os dias ${inicio} e ${fim}.`,
                icon: 'info'
            });

            return;
        }

        // Mostra os clientes que serão cobrados
        const nomes = clientesDoLote
            .map(id => {
                const cliente = dadosClientes[id];
                const dia = diaDoMes(anoAtual, mesAtual, contrato(cliente, hoje).dia);

                return `
                    <div style="
                        padding:8px;
                        margin-bottom:5px;
                        background:#f3f4f6;
                        border-radius:6px;
                        text-align:left;
                    ">
                        <b>${textoHtml(cliente.nome)}</b>
                        <br>
                        <small>
                            Vencimento dia ${dia} -
                            R$ ${parseFloat(cliente.plano || 0).toFixed(2)}
                        </small>
                    </div>
                `;
            })
            .join('');

        Swal.fire({
            title: `Cobrar dias ${inicio} a ${fim}`,
            html: `
                <p style="margin-bottom:10px;">
                    Foram encontrados
                    <b>${clientesDoLote.length} cliente(s)</b>.
                </p>

                <div style="
                    max-height:300px;
                    overflow-y:auto;
                    margin-bottom:15px;
                ">
                    ${nomes}
                </div>

                <p style="font-size:13px;color:#6b7280;">
                    As cobranças serão abertas uma por uma.
                </p>
            `,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#10b981',
            cancelButtonColor: '#ef4444',
            confirmButtonText: `
                <i class="fas fa-play"></i>
                Iniciar cobranças
            `,
            cancelButtonText: 'Cancelar'
        }).then(resultado => {

            if (!resultado.isConfirmed) {
                return;
            }

            window.filaCobrancaLote = clientesDoLote;
            window.indiceCobrancaLote = 0;
            window.cobrancaLoteAtiva = true;

            window.avancarCobrancaLote();
        });

    } catch (erro) {
        console.error('Erro cobrança em lote:', erro);

        Swal.fire(
            'Erro',
            'Erro ao preparar cobrança em lote: ' + erro.message,
            'error'
        );
    }
};


// =====================================================
// VAI PARA O PRÓXIMO CLIENTE DO LOTE
// =====================================================

window.avancarCobrancaLote = function() {

    if (!window.cobrancaLoteAtiva) {
        return;
    }

    // Um pagamento, pausa ou exclusão pode ocorrer enquanto o lote está aberto.
    while (window.indiceCobrancaLote < window.filaCobrancaLote.length) {
        const id = window.filaCobrancaLote[window.indiceCobrancaLote];
        const cliente = dadosClientes[id];
        const hoje = dataHoje(), ano = Math.floor(hoje / 10000), mes = Math.floor(hoje / 100) % 100;
        if (cliente && Number(String(cliente.pausaCobranca || '').replaceAll('-', '')) < hoje &&
            dadosHistorico[id]?.[ano]?.[mes] !== 'pago') break;
        window.indiceCobrancaLote++;
    }
    // Terminou todos
    if (
        window.indiceCobrancaLote >=
        window.filaCobrancaLote.length
    ) {

        const total = window.filaCobrancaLote.length;

        window.filaCobrancaLote = [];
        window.indiceCobrancaLote = 0;
        window.cobrancaLoteAtiva = false;

        Swal.fire({
            title: 'Lote finalizado!',
            text: `${total} cliente(s) no lote conferido.`,
            icon: 'success',
            confirmButtonColor: '#10b981'
        });

        return;
    }

    const idCliente =
        window.filaCobrancaLote[
            window.indiceCobrancaLote
        ];

    window.indiceCobrancaLote++;

    // Usa exatamente sua cobrança atual
    window.executarCobrancaManual(idCliente);
};


// =====================================================
// CANCELAR COBRANÇA EM LOTE
// =====================================================

window.cancelarCobrancaLote = function() {

    window.filaCobrancaLote = [];
    window.indiceCobrancaLote = 0;
    window.cobrancaLoteAtiva = false;

    Swal.fire({
        title: 'Cobrança interrompida',
        text: 'O restante do lote não será processado.',
        icon: 'info'
    });
};

// ==== FUNÇÃO DE COBRANÇA BLINDADA CONTRA ERROS ====
window.prepararCobrancaManual = function(id) {
    try {
        const d = dadosClientes[id];
        if(!d) {
            Swal.fire('Erro', 'Cliente não encontrado na memória do navegador.', 'error');
            return;
        }

        Swal.fire({
            title: 'Gerar Cobrança?',
            html: `Deseja gerar e enviar a fatura para <b>${textoHtml(d.nome)}</b> agora?`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#10b981', 
            cancelButtonColor: '#ef4444',  
            confirmButtonText: '<i class="fas fa-check"></i> Sim, Gerar Fatura',
            cancelButtonText: 'Cancelar'
        }).then((result) => {
            if (result.isConfirmed) {
                window.executarCobrancaManual(id);
            }
        });
    } catch(erroGeral) {
        Swal.fire('Erro no Sistema', 'Problema ao abrir janela de cobrança: ' + erroGeral.message, 'error');
    }
};

window.executarCobrancaManual = function(id) {
    try {
        const d = dadosClientes[id];
        const hoje = dataHoje();
        const referencia = window.cobrancaLoteAtiva ? hoje : vencida(d, dadosHistorico[id]) || hoje;
        const cadastro = contrato(d, hoje);
        if (!cadastro || cadastro.inicio > Math.floor(referencia / 100) || Number(String(d.pausaCobranca || '').replaceAll('-', '')) >= hoje) {
            Swal.fire('Cobrança indisponível', 'Confira o primeiro vencimento e a pausa de cobrança do cliente.', 'info');
            return;
        }
        if (dadosHistorico[id]?.[Math.floor(referencia / 10000)]?.[Math.floor(referencia / 100) % 100] === 'pago') {
            Swal.fire('Mensalidade paga', 'Esta mensalidade já tem pagamento registrado.', 'info');
            return;
        }
        const m = Math.floor(referencia / 100) % 100;
        const a = Math.floor(referencia / 10000);  

        const molde = document.createElement('div');
        molde.style.position = 'absolute';
        molde.style.left = '-9999px';
        molde.style.width = '650px';
        document.body.appendChild(molde);

        molde.innerHTML = criarHTMLFatura(d, m, a);

        const payloadValido = gerarPayloadPix(chavePixGlobal, d.plano);
        const titularSeguro = titularPixGlobal || "MATUTONET";
        
        // MENSAGEM LIMPA: PIX Removido daqui
        const textoMensagem = `Olá *${(d.nome||"").split(' ')[0]}*, tudo bem?\nSua fatura da *MatutoNet* já está disponível!\n\nValor: *R$ ${parseFloat(d.plano||0).toFixed(2)}*\n\n*Dados para Pagamento:*\nRecebedor: *${titularSeguro}*\nChave PIX: ${chavePixGlobal}\n\nO Código PIX Copia e Cola será enviado logo abaixo! 👇`; 
        
        Swal.fire({ title: 'Desenhando a Fatura...', allowOutsideClick: false, didOpen: () => Swal.showLoading() }); 

        html2canvas(molde, { scale: 1.5, useCORS: true, logging: false }).then(canvas => { 
            try {
                document.body.removeChild(molde); 
                const imgData = canvas.toDataURL('image/png');
                const numeroCliente = (d.telefone || "").replace(/\D/g, '');
                
                window.tempImgData = imgData;
                window.tempTextoMensagem = textoMensagem;
                window.tempNomeCliente = d.nome || "Cliente";

                let htmlBotoes = `
                    <p style="font-size: 13px; font-weight: bold; margin-bottom: 5px; color: #374151; text-align: left;">Passo 1: Enviar Mensagem</p>
                `;
                
                if (numeroCliente.length >= 10) {
                    const urlWa = `https://wa.me/55${numeroCliente}?text=${encodeURIComponent(textoMensagem)}`;
                    htmlBotoes += `<a href="${urlWa}" target="_blank" style="display:block; background:#25D366; color:white; padding:12px; text-decoration:none; border-radius:6px; font-weight:bold; margin-bottom:15px; font-size:14px; text-align:center;"><i class="fab fa-whatsapp"></i> 1️⃣ Enviar Saudação s/ PIX</a>`;
                }
                
                // Botão e Caixa apenas do PIX
                htmlBotoes += `
                    <p style="font-size: 13px; font-weight: bold; margin-bottom: 5px; color: #374151; text-align: left;">Passo 2: Mandar o PIX Solto</p>
                    <textarea id="pixTemporario" style="width: 100%; height: 40px; padding: 5px; border-radius: 6px; border: 1px solid #ccc; font-size: 11px; margin-bottom: 5px;" readonly>${textoHtml(payloadValido)}</textarea>
                    <button onclick="window.copiarTextoZap('pixTemporario')" style="display:block; width: 100%; background:#10b981; color:white; padding:12px; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:14px; text-align:center; margin-bottom: 15px;"><i class="fas fa-copy"></i> 2️⃣ Copiar SÓ O PIX</button>
                    
                    <button onclick="window.acionarCompartilhamentoNativo()" style="display:block; width: 100%; background:#3b82f6; color:white; padding:12px; border:none; border-radius:6px; font-weight:bold; cursor:pointer; font-size:14px; text-align:center;"><i class="fas fa-share-alt"></i> Compartilhar Foto (Opcional)</button>
                `;
                
                Swal.fire({ 
    title: window.cobrancaLoteAtiva
        ? `Cobrança ${window.indiceCobrancaLote} de ${window.filaCobrancaLote.length}`
        : 'Fatura Pronta!',

    html: `
        <div style="
            max-height:150px;
            overflow-y:auto;
            border:1px solid #ccc;
            border-radius:8px;
            margin-bottom:15px;
        ">
            <img src="${imgData}" style="width:100%;">
        </div>

        ${htmlBotoes}
    `,

    showConfirmButton: true,

    confirmButtonText: window.cobrancaLoteAtiva
        ? '<i class="fas fa-arrow-right"></i> Próximo cliente'
        : 'Fechar Tela',

    confirmButtonColor: '#3b82f6',

    showCancelButton: window.cobrancaLoteAtiva,

    cancelButtonText: 'Parar lote',

    cancelButtonColor: '#ef4444',

    allowOutsideClick: !window.cobrancaLoteAtiva,
    allowEscapeKey: !window.cobrancaLoteAtiva

}).then(resultado => {

    // Cobrança individual normal
    if (!window.cobrancaLoteAtiva) {
        return;
    }

    // Próximo cliente
    if (resultado.isConfirmed) {
        window.avancarCobrancaLote();
        return;
    }

    // Parar lote
    window.cancelarCobrancaLote();
});
            } catch(erroInterno) {
                Swal.fire('Erro na Imagem', 'Falha ao processar o desenho: ' + erroInterno.message, 'error');
            }
        }).catch(errDesenho => {
            document.body.removeChild(molde);
            Swal.fire('Erro no html2canvas', 'Falha ao transformar a fatura em foto: ' + errDesenho.message, 'error');
        }); 
    } catch(erroFatal) {
        Swal.fire('Erro Crítico', 'Falha geral na cobrança manual: ' + erroFatal.message, 'error');
    }
};

window.acionarCompartilhamentoNativo = async function() {
    if (!navigator.share) {
        Swal.fire('Aviso', 'Seu celular não suporta compartilhar direto daqui. Segure a imagem com o dedo para salvar ou mandar pro Zap.', 'info');
        return;
    }
    try {
        const blob = await (await fetch(window.tempImgData)).blob();
        const file = new File([blob], `Fatura_${window.tempNomeCliente.replace(/\s+/g, '_')}.png`, { type: 'image/png' });
        await navigator.share({
            title: 'Fatura MatutoNet',
            text: window.tempTextoMensagem,
            files: [file]
        });
    } catch(e) {
        console.log("Compartilhamento fechado pelo usuário.");
    }
};

function abrirVencidos() {
    mostrandoAtrasados = true;
    localStorage.setItem('filtroAtrasado_MatutoNet', 'true');
    document.getElementById('buscaCliente').value = '';
    window.mostrarSessao('clientes');
    window.renderizarClientes();
}
document.getElementById('abrirVencidos').onclick = abrirVencidos;
if (location.hash === '#vencidos') window.addEventListener('load', abrirVencidos);
window.addEventListener('hashchange', () => { if (location.hash === '#vencidos') abrirVencidos(); });
let ultimoDia = dataHoje();
function atualizarDia() {
    const hoje = dataHoje();
    if (hoje !== ultimoDia && auth.currentUser) {
        ultimoDia = hoje;
        window.atualizarMiniDashboard();
        window.renderizarClientes();
        if (clienteAtualHistorico && dadosClientes[clienteAtualHistorico]) window.carregarMesesHistorico();
    }
}
setInterval(atualizarDia, 60000);
document.addEventListener('visibilitychange', atualizarDia);
