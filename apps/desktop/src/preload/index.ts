// Ponte segura entre a interface e o processo principal.
// A interface só consegue fazer o que está listado aqui.
import { contextBridge, ipcRenderer } from 'electron'
import type {
  EstadoAtualizacao,
  IdentificacaoDisco,
  IdentificacaoPasta,
  PastaEncontrada,
  VolumeExterno
} from '@director/core'

const discos = {
  disponivel: (): Promise<boolean> => ipcRenderer.invoke('discos:disponivel'),
  volumes: (): Promise<VolumeExterno[]> => ipcRenderer.invoke('discos:volumes'),
  registrar: (caminho: string, ident: IdentificacaoDisco): Promise<void> =>
    ipcRenderer.invoke('discos:registrar', caminho, ident),
  pastas: (caminho: string): Promise<PastaEncontrada[]> => ipcRenderer.invoke('discos:pastas', caminho),
  medir: (caminho: string, relativo: string): Promise<{ tamanho: number; qtd: number }> =>
    ipcRenderer.invoke('discos:medir', caminho, relativo),
  cancelarMedicao: (caminho: string, relativo: string): Promise<void> =>
    ipcRenderer.invoke('discos:cancelar-medicao', caminho, relativo),
  vincular: (caminho: string, relativo: string, ident: IdentificacaoPasta, substituir = false): Promise<void> =>
    ipcRenderer.invoke('discos:vincular', caminho, relativo, ident, substituir),
  desvincular: (caminho: string, relativo: string, projetoId: string): Promise<void> =>
    ipcRenderer.invoke('discos:desvincular', caminho, relativo, projetoId),
  escolherPasta: (caminho: string | null): Promise<{ volume: string; pasta: PastaEncontrada } | null> =>
    ipcRenderer.invoke('discos:escolher-pasta', caminho),
  analisar: (caminho: string, relativo: string): Promise<{ temVideo: boolean; temFoto: boolean; dataGravacao: string | null }> =>
    ipcRenderer.invoke('discos:analisar', caminho, relativo),
  mostrarNoFinder: (caminho: string, relativo: string): Promise<void> =>
    ipcRenderer.invoke('discos:mostrar', caminho, relativo),
  aoMudar: (callback: () => void): (() => void) => {
    const ouvinte = (): void => callback()
    ipcRenderer.on('discos:mudou', ouvinte)
    return () => ipcRenderer.removeListener('discos:mudou', ouvinte)
  }
}

const api = {
  discos,
  plataforma: process.platform,
  versao: (): Promise<string> => ipcRenderer.invoke('app:versao'),
  sair: (): Promise<void> => ipcRenderer.invoke('app:sair'),
  definirTema: (modo: 'escuro' | 'claro' | 'sistema'): Promise<void> => ipcRenderer.invoke('app:tema', modo),
  aoComandoEditar: (callback: (comando: 'desfazer' | 'refazer') => void): (() => void) => {
    const ouvinte = (_evento: unknown, comando: 'desfazer' | 'refazer'): void => callback(comando)
    ipcRenderer.on('editar:comando', ouvinte)
    return () => ipcRenderer.removeListener('editar:comando', ouvinte)
  },
  atualizacao: {
    estadoAtual: (): Promise<EstadoAtualizacao> => ipcRenderer.invoke('atualizacao:estado-atual'),
    verificar: (): Promise<EstadoAtualizacao> => ipcRenderer.invoke('atualizacao:verificar'),
    baixar: (): Promise<void> => ipcRenderer.invoke('atualizacao:baixar'),
    instalar: (): Promise<void> => ipcRenderer.invoke('atualizacao:instalar'),
    aoMudar: (callback: (estado: EstadoAtualizacao) => void): (() => void) => {
      const ouvinte = (_evento: unknown, estado: EstadoAtualizacao): void => callback(estado)
      ipcRenderer.on('atualizacao:estado', ouvinte)
      return () => ipcRenderer.removeListener('atualizacao:estado', ouvinte)
    }
  }
}

contextBridge.exposeInMainWorld('director', api)

export type DirectorApi = typeof api
