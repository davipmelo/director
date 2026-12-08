// Ponte segura entre a interface e o processo principal.
// A interface só consegue fazer o que está listado aqui.
import { contextBridge, ipcRenderer } from 'electron'
import type { EstadoAtualizacao } from '@director/core'

const api = {
  plataforma: process.platform,
  versao: (): Promise<string> => ipcRenderer.invoke('app:versao'),
  sair: (): Promise<void> => ipcRenderer.invoke('app:sair'),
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
