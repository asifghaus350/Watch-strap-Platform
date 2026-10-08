/** The account's photo, or its initials on a green circle. */
export default function Avatar({ user, className = 'size-20 text-2xl' }) {
  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  return user.avatar ? (
    <img src={user.avatar} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
  ) : (
    <span
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-forest font-display text-white`}
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}
