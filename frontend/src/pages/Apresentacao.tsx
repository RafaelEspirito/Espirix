import { useEffect, useState } from 'react'
import { Expand, Minimize, RefreshCw } from 'lucide-react'
import { api, mensagemErro } from '../services/api'
import type { Devedor, ResumoCategoria, ResumoDashboard } from '../types/api'
import { brl, inteiro } from '../lib/format'
import { useAuth } from '../contexts/Auth'
import { usePreferences } from '../contexts/Preferences'
import { Button, Card, CardTitle, Empty, ErrorNotice, Loading, PrivacyPlaceholder, SectionHeading } from '../components/UI'

type Dados = {
  receber: ResumoDashboard
  pagar: ResumoDashboard
  devedores: Devedor[]
  categorias: ResumoCategoria[]
}

export function Apresentacao() {
  const { user } = useAuth()
  const { privacidade } = usePreferences()
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [atualizacao, setAtualizacao] = useState(0)
  const [telaCheia, setTelaCheia] = useState(false)

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setErro('')
    Promise.all([
      api.resumo('RECEBER'),
      api.resumo('PAGAR'),
      api.topDevedores('RECEBER', 5),
      api.resumoCategorias(),
    ]).then(([receber, pagar, devedores, categorias]) => {
      if (ativo) setDados({ receber, pagar, devedores, categorias })
    }).catch((e: unknown) => { if (ativo) setErro(mensagemErro(e)) })
      .finally(() => { if (ativo) setCarregando(false) })
    return () => { ativo = false }
  }, [atualizacao])

  const alternarTelaCheia = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
      setTelaCheia(Boolean(document.fullscreenElement))
    } catch { setErro('Este navegador não permitiu abrir em tela cheia.') }
  }
  const categoriaMax = Math.max(1, ...(dados?.categorias.map(c => c.totalPagoMes) ?? []))
  const devedorMax = Math.max(1, ...(dados?.devedores.map(c => c.saldoDevedor) ?? []))

  return <div className="space-y-6 espirix-apresentacao">
    <SectionHeading title="Modo apresentação" subtitle={`Resumo gerencial · ${user?.empresa.nome ?? 'Empresa'} · ${new Date().toLocaleDateString('pt-BR')}`} action={<div className="flex flex-wrap gap-2 no-print">
      <Button variant="secondary" onClick={() => setAtualizacao(v => v + 1)}><RefreshCw size={16}/> Atualizar</Button>
      <Button onClick={() => void alternarTelaCheia()}>{telaCheia ? <Minimize size={16}/> : <Expand size={16}/>} {telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}</Button>
    </div>}/>
    {erro && <ErrorNotice error={erro}/>}
    {carregando ? <Loading label="Preparando indicadores da empresa..."/> : privacidade ? <PrivacyPlaceholder/> : dados ? <>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="metric"><p className="muted text-sm">Saldo a receber</p><p className="text-2xl font-extrabold mt-3">{brl(dados.receber.dividaAtiva)}</p><p className="text-xs muted mt-2">{inteiro(dados.receber.quantidadeTitulosAbertos)} títulos abertos</p></Card>
        <Card className="metric"><p className="muted text-sm">Recebimentos do mês</p><p className="text-2xl font-extrabold mt-3">{brl(dados.receber.totalPagamentosMes)}</p><p className="text-xs muted mt-2">Pagamentos registrados no período corrente</p></Card>
        <Card className="metric"><p className="muted text-sm">Saldo a pagar</p><p className="text-2xl font-extrabold mt-3">{brl(dados.pagar.dividaAtiva)}</p><p className="text-xs muted mt-2">{inteiro(dados.pagar.quantidadeTitulosAbertos)} obrigações abertas</p></Card>
        <Card className="metric"><p className="muted text-sm">Pagamentos do mês</p><p className="text-2xl font-extrabold mt-3">{brl(dados.pagar.totalPagamentosMes)}</p><p className="text-xs muted mt-2">Conforme as baixas registradas</p></Card>
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <Card><CardTitle title="Maiores saldos em aberto" subtitle="Clientes com maior saldo a receber; valores não equivalem a vendas do mês"/>
          {dados.devedores.length ? <div className="space-y-4">{dados.devedores.map(c => <div key={c.clienteId}>
            <div className="flex justify-between gap-3 text-sm mb-2"><span className="truncate">{c.nomeFantasia || c.razaoSocial}</span><strong className="whitespace-nowrap">{brl(c.saldoDevedor)}</strong></div>
            <div className="track"><div className="track-fill" style={{ width: `${100 * c.saldoDevedor / devedorMax}%` }}/></div>
          </div>)}</div> : <Empty title="Sem saldos a receber"/>}</Card>
        <Card><CardTitle title="Onde mais gastamos neste mês" subtitle="Categorias de despesas manuais pagas neste mês; não inclui valores apenas previstos"/>
          {dados.categorias.length ? <div className="space-y-4">{dados.categorias.slice(0, 8).map(c => <div key={c.nome}>
            <div className="flex justify-between gap-3 text-sm mb-2"><span className="truncate">{c.nome}</span><strong className="whitespace-nowrap">{brl(c.totalPagoMes)}</strong></div>
            <div className="track"><div className="track-fill" style={{ width: `${100 * c.totalPagoMes / categoriaMax}%`, background: '#8b5cf6' }}/></div>
          </div>)}</div> : <Empty title="Sem baixas de despesas manuais no mês"/>}</Card>
      </div>
      <Card><CardTitle title="Pontos de atenção" subtitle="Indicadores operacionais, não recomendações automáticas de bloqueio de vendas"/>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="mini-stat"><p className="muted text-xs">Recebíveis vencidos</p><strong className="block mt-2 text-lg">{brl(dados.receber.totalVencido)}</strong></div>
          <div className="mini-stat"><p className="muted text-xs">Contas a pagar vencidas</p><strong className="block mt-2 text-lg">{brl(dados.pagar.totalVencido)}</strong></div>
          <div className="mini-stat"><p className="muted text-xs">Previsão de recebimentos · 30 dias</p><strong className="block mt-2 text-lg">{brl(dados.receber.aVencer30Dias)}</strong></div>
        </div>
        <p className="text-xs muted mt-4">Valores calculados a partir dos títulos e pagamentos cadastrados no Espirix. Conferir com extratos bancários e ERP antes de tomar decisões.</p>
      </Card>
    </> : <Empty title="Não foi possível montar a apresentação"/>}
  </div>
}
