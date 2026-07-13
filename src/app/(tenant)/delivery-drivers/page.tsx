'use client'

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Plus, Bike, Edit, Trash2, MapPin, Phone, Mail, DollarSign, CheckCircle, XCircle, Clock } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'

interface DeliveryDriver {
  id: string
  name: string
  phone: string
  email?: string | null
  vehicleType?: string | null
  vehiclePlate?: string | null
  status: 'available' | 'delivering' | 'offline'
  commissionRate?: number | null
  totalDeliveries: number
  totalEarnings: number
  isActive: boolean
  hasAppAccess?: boolean
}

export default function DeliveryDriversPage() {
  const { data: session } = useSession()
  const [drivers, setDrivers] = useState<DeliveryDriver[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingDriver, setEditingDriver] = useState<DeliveryDriver | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    appPin: '',
    vehicleType: '',
    vehiclePlate: '',
    commissionRate: '',
    isActive: true,
  })

  useEffect(() => {
    loadDrivers()
  }, [])

  const loadDrivers = async () => {
    try {
      const response = await fetch('/api/delivery-drivers')
      if (response.ok) {
        const data = await response.json()
        setDrivers(data.drivers || [])
      }
    } catch (error) {
      console.error('Erro ao carregar entregadores:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const url = editingDriver
        ? `/api/delivery-drivers/${editingDriver.id}`
        : '/api/delivery-drivers'
      const method = editingDriver ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          commissionRate: formData.commissionRate ? parseFloat(formData.commissionRate) : null,
          appPin: formData.appPin || undefined,
        }),
      })

      if (response.ok) {
        toast({
          title: 'Sucesso!',
          description: editingDriver ? 'Entregador atualizado' : 'Entregador criado',
        })
        setShowForm(false)
        setEditingDriver(null)
        resetForm()
        loadDrivers()
      } else {
        const error = await response.json()
        throw new Error(error.error || 'Erro ao salvar')
      }
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error.message || 'Não foi possível salvar o entregador',
        variant: 'destructive',
      })
    }
  }

  const handleEdit = (driver: DeliveryDriver) => {
    setEditingDriver(driver)
    setFormData({
      name: driver.name,
      phone: driver.phone,
      email: driver.email || '',
      appPin: '',
      vehicleType: driver.vehicleType || '',
      vehiclePlate: driver.vehiclePlate || '',
      commissionRate: driver.commissionRate?.toString() || '',
      isActive: driver.isActive,
    })
    setShowForm(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este entregador?')) return

    try {
      const response = await fetch(`/api/delivery-drivers/${id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        toast({
          title: 'Sucesso!',
          description: 'Entregador excluído',
        })
        loadDrivers()
      } else {
        throw new Error('Erro ao excluir')
      }
    } catch (error) {
      toast({
        title: 'Erro',
        description: 'Não foi possível excluir o entregador',
        variant: 'destructive',
      })
    }
  }

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'offline' ? 'available' : 'offline'
    try {
      const response = await fetch(`/api/delivery-drivers/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })

      if (response.ok) {
        toast({
          title: 'Sucesso!',
          description: `Status atualizado para ${newStatus === 'available' ? 'Disponível' : 'Offline'}`,
        })
        loadDrivers()
      }
    } catch (error) {
      toast({
        title: 'Erro',
        description: 'Não foi possível atualizar o status',
        variant: 'destructive',
      })
    }
  }

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      email: '',
      appPin: '',
      vehicleType: '',
      vehiclePlate: '',
      commissionRate: '',
      isActive: true,
    })
    setEditingDriver(null)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'available':
        return 'bg-green-100 dark:bg-green-900/20 text-green-800 dark:text-green-400'
      case 'delivering':
        return 'bg-blue-100 dark:bg-blue-900/20 text-blue-800 dark:text-blue-400'
      case 'offline':
        return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-400'
      default:
        return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-400'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'available':
        return 'Disponível'
      case 'delivering':
        return 'Em Entrega'
      case 'offline':
        return 'Offline'
      default:
        return status
    }
  }

  if (loading) {
    return (
      <div className="w-full">
        <div className="flex items-center justify-center min-h-[400px]">
          <p className="text-gray-500 dark:text-gray-400">Carregando entregadores...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Entregadores</h1>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
              Gerencie seus entregadores e acompanhe o desempenho
            </p>
          </div>
          <Button
            onClick={() => {
              resetForm()
              setShowForm(true)
            }}
            className="bg-blue-500 hover:bg-blue-600 text-white"
          >
            <Plus className="h-4 w-4 mr-2" />
            Novo Entregador
          </Button>
        </div>
      </div>

      {showForm && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            {editingDriver ? 'Editar Entregador' : 'Novo Entregador'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name" className="text-gray-700 dark:text-gray-300">Nome *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>

              <div>
                <Label htmlFor="phone" className="text-gray-700 dark:text-gray-300">Telefone *</Label>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  required
                  placeholder="(00) 00000-0000"
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>

              <div>
                <Label htmlFor="email" className="text-gray-700 dark:text-gray-300">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>

              <div>
                <Label htmlFor="appPin" className="text-gray-700 dark:text-gray-300">PIN de acesso do app</Label>
                <Input
                  id="appPin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={formData.appPin}
                  onChange={(e) =>
                    setFormData({ ...formData, appPin: e.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  placeholder={editingDriver ? 'Deixe vazio para manter PIN atual' : 'Ex.: 1234'}
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  O entregador usa telefone + PIN para entrar no app nativo.
                </p>
              </div>

              <div>
                <Label htmlFor="vehicleType" className="text-gray-700 dark:text-gray-300">Tipo de Veículo</Label>
                <Input
                  id="vehicleType"
                  value={formData.vehicleType}
                  onChange={(e) => setFormData({ ...formData, vehicleType: e.target.value })}
                  placeholder="Moto, Carro, Bicicleta"
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>

              <div>
                <Label htmlFor="vehiclePlate" className="text-gray-700 dark:text-gray-300">Placa do Veículo</Label>
                <Input
                  id="vehiclePlate"
                  value={formData.vehiclePlate}
                  onChange={(e) => setFormData({ ...formData, vehiclePlate: e.target.value.toUpperCase() })}
                  placeholder="ABC-1234"
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>

              <div>
                <Label htmlFor="commissionRate" className="text-gray-700 dark:text-gray-300">
                  Taxa de Comissão (%)
                </Label>
                <Input
                  id="commissionRate"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={formData.commissionRate}
                  onChange={(e) => setFormData({ ...formData, commissionRate: e.target.value })}
                  placeholder="5.00"
                  className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="isActive"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="dark:accent-blue-500"
              />
              <Label htmlFor="isActive" className="text-gray-700 dark:text-gray-300 cursor-pointer">
                Entregador ativo
              </Label>
            </div>

            <div className="flex gap-4">
              <Button type="submit" className="bg-blue-500 hover:bg-blue-600 text-white">
                {editingDriver ? 'Atualizar' : 'Criar'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
              >
                Cancelar
              </Button>
            </div>
          </form>
        </div>
      )}

      {drivers.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-12 text-center">
          <Bike className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Nenhum entregador cadastrado</h3>
          <p className="text-gray-600 dark:text-gray-400 mb-6">Comece adicionando seu primeiro entregador</p>
          <Button
            onClick={() => {
              resetForm()
              setShowForm(true)
            }}
            className="bg-blue-500 hover:bg-blue-600 text-white"
          >
            <Plus className="h-4 w-4 mr-2" />
            Adicionar Primeiro Entregador
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {drivers.map((driver) => (
            <div
              key={driver.id}
              className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/20 flex items-center justify-center">
                    <Bike className="h-6 w-6 text-blue-500" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{driver.name}</h3>
                    <span
                      className={`inline-block px-2 py-1 text-xs font-medium rounded mt-1 ${getStatusColor(driver.status)}`}
                    >
                      {getStatusLabel(driver.status)}
                    </span>
                    {driver.hasAppAccess && (
                      <span className="ml-2 inline-block rounded bg-emerald-100 px-2 py-1 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        APP ATIVO
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(driver)}
                    className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDelete(driver.id)}
                    className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                  <Phone className="h-4 w-4" />
                  <span>{driver.phone}</span>
                </div>
                {driver.email && (
                  <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <Mail className="h-4 w-4" />
                    <span>{driver.email}</span>
                  </div>
                )}
                {driver.vehicleType && (
                  <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <Bike className="h-4 w-4" />
                    <span>{driver.vehicleType} {driver.vehiclePlate && `- ${driver.vehiclePlate}`}</span>
                  </div>
                )}
                {driver.commissionRate && (
                  <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <DollarSign className="h-4 w-4" />
                    <span>Comissão: {driver.commissionRate}%</span>
                  </div>
                )}
              </div>

              <div className="border-t border-gray-200 dark:border-gray-700 pt-4 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600 dark:text-gray-400">Total de Entregas:</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{driver.totalDeliveries}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600 dark:text-gray-400">Ganhos Totais:</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(driver.totalEarnings)}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleStatus(driver.id, driver.status)}
                  className={`w-full ${
                    driver.status === 'offline'
                      ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800'
                      : 'bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600'
                  }`}
                >
                  {driver.status === 'offline' ? (
                    <>
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Marcar como Disponível
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 mr-2" />
                      Marcar como Offline
                    </>
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}


