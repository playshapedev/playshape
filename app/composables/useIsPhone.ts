/** Below this width the app switches to its phone layout. Matches Tailwind's `md`. */
export const PHONE_MAX_WIDTH = 767

/**
 * True on phone-width screens. Editors use it to show chat and preview as
 * tabs instead of side by side.
 */
export function useIsPhone() {
  const isPhone = useState('is-phone', () => false)
  if (!import.meta.server) {
    onMounted(() => {
      const query = window.matchMedia(`(max-width: ${PHONE_MAX_WIDTH}px)`)
      const update = () => { isPhone.value = query.matches }
      update()
      query.addEventListener('change', update)
      onUnmounted(() => query.removeEventListener('change', update))
    })
  }
  return isPhone
}
