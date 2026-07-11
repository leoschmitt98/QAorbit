import { Router } from 'express'
import {
  attachSession,
  authenticateUser,
  clearSession,
  createUserAccount,
  currentActiveSession,
  deleteUserAccount,
  listUsers,
} from '../lib/auth.js'

const router = Router()

router.get('/me', async (req, res) => {
  try {
    const session = await currentActiveSession(req)
    if (!session) {
      clearSession(res)
      return res.status(401).json({ message: 'Nao autenticado.' })
    }

    return res.json(session)
  } catch (error) {
    return res.status(500).json({
      message: 'Nao foi possivel validar a sessao.',
      detail: error instanceof Error ? error.message : 'Erro desconhecido',
    })
  }
})

router.get('/users', async (req, res) => {
  const session = await currentActiveSession(req)
  if (!session || !session.canViewAll) {
    return res.status(401).json({ message: 'Nao autenticado.' })
  }

  try {
    const users = await listUsers()
    return res.json(users)
  } catch (error) {
    return res.status(500).json({
      message: 'Nao foi possivel listar os usuarios.',
      detail: error instanceof Error ? error.message : 'Erro desconhecido',
    })
  }
})

router.post('/login', async (req, res) => {
  try {
    const user = await authenticateUser(req.body?.email, req.body?.password)
    if (!user) {
      return res.status(401).json({ message: 'Email ou senha invalidos.' })
    }

    attachSession(res, user)
    return res.json(user)
  } catch (error) {
    return res.status(500).json({
      message: 'Nao foi possivel realizar login.',
      detail: error instanceof Error ? error.message : 'Erro desconhecido',
    })
  }
})

router.post('/logout', (_req, res) => {
  clearSession(res)
  return res.json({ ok: true })
})

router.post('/users', async (req, res) => {
  const session = await currentActiveSession(req)
  if (!session || !session.canViewAll) {
    return res.status(403).json({ message: 'Acesso restrito a administradores.' })
  }

  try {
    const user = await createUserAccount(req.body ?? {})
    return res.status(201).json(user)
  } catch (error) {
    return res.status(400).json({
      message: error instanceof Error ? error.message : 'Nao foi possivel criar o usuario.',
    })
  }
})

router.delete('/users/:userId', async (req, res) => {
  const session = await currentActiveSession(req)
  if (!session || !session.canViewAll) {
    return res.status(403).json({ message: 'Acesso restrito a administradores.' })
  }

  try {
    const result = await deleteUserAccount(req.params.userId, session)
    return res.json(result)
  } catch (error) {
    return res.status(400).json({
      message: error instanceof Error ? error.message : 'Nao foi possivel excluir o usuario.',
    })
  }
})

export default router
