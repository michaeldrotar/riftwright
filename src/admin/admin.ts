const ACCOUNT = import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account/account.js'

/** Fulfilled for admins while they are signed in, and in local copies. To anyone else there's no such page: https://github.com/michaeldrotar/stay-put-games#admin-pages */
export const admin = (import(/* @vite-ignore */ new URL('../admin/admin.js', ACCOUNT).href) as Promise<{ admin: Promise<void> }>).then((m) => m.admin)

/** Asks the studio's save store something, as whoever is signed in. */
export async function store<T>(name: string, args: object): Promise<T> {
  const session = await import(/* @vite-ignore */ new URL('session.js', ACCOUNT).href)
  await session.openSession()
  return session.store(name, args)
}
