'use client'

import { useState, useEffect } from 'react'
import { supabase, getSettings, updateSettings, initializeRooms, getTodayQueues, resetQueues, getRooms, updateRoom, Settings, Queue, Room } from '@/lib/supabase'
import Link from 'next/link'

export default function AdminPage() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [queues, setQueues] = useState<Queue[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [totalRooms, setTotalRooms] = useState(2)
  const [startTime, setStartTime] = useState('08:00')
  const [endTime, setEndTime] = useState('12:00')
  const [autoMode, setAutoMode] = useState(false)
  const [autoDuration, setAutoDuration] = useState(5)
  const [priestNames, setPriestNames] = useState<{[key: string]: string}>({})

  useEffect(() => {
    loadData()
    
    const channel = supabase
      .channel('admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queues' }, loadQueues)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function loadData() {
    const [s, q, r] = await Promise.all([getSettings(), getTodayQueues(), getRooms()])
    if (s) {
      setSettings(s)
      setTotalRooms(s.total_rooms)
      setStartTime(s.start_time)
      setEndTime(s.end_time)
      setAutoMode(s.auto_mode)
      setAutoDuration(s.auto_duration)
    }
    setQueues(q)
    setRooms(r)
    
    // Load priest names
    const names: {[key: string]: string} = {}
    r.forEach(room => {
      names[room.id] = room.priest_name || ''
    })
    setPriestNames(names)
    
    setLoading(false)
  }

  async function loadQueues() {
    const q = await getTodayQueues()
    setQueues(q)
  }

  async function handleToggle() {
    if (!settings) return
    setSaving(true)
    const newStatus = !settings.is_active
    if (newStatus) {
      await initializeRooms(totalRooms)
      // Reload rooms setelah initialize
      const r = await getRooms()
      setRooms(r)
      const names: {[key: string]: string} = {}
      r.forEach(room => { names[room.id] = '' })
      setPriestNames(names)
    }
    await updateSettings({ is_active: newStatus })
    await loadData()
    setSaving(false)
  }

  async function handleSave() {
    setSaving(true)
    await updateSettings({ 
      total_rooms: totalRooms, 
      start_time: startTime, 
      end_time: endTime, 
      auto_mode: autoMode, 
      auto_duration: autoDuration 
    })
    
    // Update jika jumlah kamar berubah
    if (settings?.total_rooms !== totalRooms) {
      await initializeRooms(totalRooms)
    }
    
    await loadData()
    alert('Tersimpan!')
    setSaving(false)
  }

  async function handleSavePriestName(roomId: string) {
    setSaving(true)
    await updateRoom(roomId, { priest_name: priestNames[roomId] || null })
    setSaving(false)
  }

  async function handleReset() {
    if (!confirm('Reset semua antrian hari ini?')) return
    setSaving(true)
    await resetQueues()
    await loadData()
    setSaving(false)
  }

  const waiting = queues.filter(q => q.status === 'waiting').length
  const completed = queues.filter(q => q.status === 'completed').length

  if (loading) return <div className="min-h-screen flex items-center justify-center">Memuat...</div>

  return (
    <div className="min-h-screen bg-church-cream">
      <header className="bg-church-dark text-white py-6 px-4">
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          <Link href="/" className="text-white opacity-70 hover:opacity-100">←</Link>
          <h1 className="text-2xl">Panel Admin</h1>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <div className="card text-center">
            <div className="text-2xl font-bold text-amber-600">{waiting}</div>
            <div className="text-sm text-gray-500">Menunggu</div>
          </div>
          <div className="card text-center">
            <div className="text-2xl font-bold text-blue-600">{queues.length - waiting - completed}</div>
            <div className="text-sm text-gray-500">Proses</div>
          </div>
          <div className="card text-center">
            <div className="text-2xl font-bold text-green-600">{completed}</div>
            <div className="text-sm text-gray-500">Selesai</div>
          </div>
        </div>

        {/* Toggle */}
        <div className="card flex items-center justify-between">
          <div>
            <h2 className="font-medium">Status Pendaftaran</h2>
            <p className="text-sm text-gray-500">
              {settings?.is_active ? 'Sedang dibuka' : 'Ditutup'}
            </p>
          </div>
          <button
            onClick={handleToggle}
            disabled={saving}
            className={settings?.is_active ? 'px-6 py-2 bg-red-500 text-white rounded-lg' : 'px-6 py-2 bg-green-500 text-white rounded-lg'}
          >
            {settings?.is_active ? 'Tutup' : 'Buka'}
          </button>
        </div>

        {/* Settings */}
        <div className="card space-y-4">
          <h2 className="font-medium text-lg">Pengaturan Umum</h2>
          
          <div>
            <label className="block text-sm text-gray-600 mb-1">Jumlah Kamar</label>
            <input type="number" min="1" max="10" value={totalRooms} onChange={e => setTotalRooms(+e.target.value)} className="input-field w-32" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">Jam Mulai</label>
              <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">Jam Selesai</label>
              <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="input-field" />
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={autoMode} onChange={e => setAutoMode(e.target.checked)} className="w-5 h-5" />
              <span>Mode Otomatis (pindah setelah X menit)</span>
            </label>
            {autoMode && (
              <div className="mt-3 ml-8">
                <label className="text-sm text-gray-600">Durasi per pengakuan (menit)</label>
                <input type="number" min="1" max="30" value={autoDuration} onChange={e => setAutoDuration(+e.target.value)} className="input-field w-24 ml-2" />
                <p className="text-xs text-gray-500 mt-1">
                  * Durasi ini juga digunakan untuk menghitung estimasi waktu
                </p>
              </div>
            )}
          </div>

          <button onClick={handleSave} disabled={saving} className="btn-primary">
            Simpan Pengaturan
          </button>
        </div>

        {/* Nama Imam per Kamar */}
        {rooms.length > 0 && (
          <div className="card space-y-4">
            <h2 className="font-medium text-lg">Nama Imam per Kamar</h2>
            <p className="text-sm text-gray-500">
              Opsional: Tambahkan nama imam untuk membantu umat memilih kamar
            </p>
            
            <div className="space-y-3">
              {rooms.map(room => (
                <div key={room.id} className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-church-burgundy text-white rounded-full flex items-center justify-center font-bold">
                    {room.room_number}
                  </div>
                  <input
                    type="text"
                    value={priestNames[room.id] || ''}
                    onChange={e => setPriestNames({...priestNames, [room.id]: e.target.value})}
                    placeholder="Nama Imam (opsional)"
                    className="input-field flex-1"
                  />
                  <button
                    onClick={() => handleSavePriestName(room.id)}
                    disabled={saving}
                    className="px-4 py-2 bg-church-gold text-church-dark rounded-lg text-sm"
                  >
                    Simpan
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reset */}
        <div className="card border-2 border-red-200 bg-red-50">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-red-700">Reset Antrian</h3>
              <p className="text-sm text-red-600">Hapus semua antrian hari ini</p>
            </div>
            <button onClick={handleReset} disabled={saving} className="px-4 py-2 text-red-600 hover:bg-red-100 rounded-lg">
              Reset
            </button>
          </div>
        </div>

        {/* Links */}
        <div className="grid grid-cols-2 gap-4">
          <Link href="/operator" className="card text-center hover:shadow-xl transition-shadow">
            <div className="text-3xl mb-2">🚪</div>
            <div className="font-medium">Panel Operator</div>
          </Link>
          <Link href="/display" className="card text-center hover:shadow-xl transition-shadow">
            <div className="text-3xl mb-2">📺</div>
            <div className="font-medium">Display</div>
          </Link>
        </div>
      </main>
    </div>
  )
}
