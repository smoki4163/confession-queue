import './globals.css'

export const metadata = {
  title: 'Antrian Pengakuan Dosa',
  description: 'Sistem Antrian Pengakuan Dosa',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}
