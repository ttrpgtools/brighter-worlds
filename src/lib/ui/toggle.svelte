<script lang="ts">
  interface Props {
    value: boolean;
    label?: string;
    disabled?: boolean;
  }

  let { value = $bindable(), label, disabled = false }: Props = $props();
  function toggle() {
    if (!disabled) value = !value;
  }
</script>

<button
  type="button"
  class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:border-transparent focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus:ring-offset-gray-900 {value
    ? `bg-purple-500`
    : `bg-gray-200 dark:bg-gray-600`}"
  role="switch"
  aria-checked={value}
  {disabled}
  aria-label={label}
  onclick={toggle}
>
  <span class="sr-only">{label ?? 'Use setting'}</span>
  <span
    aria-hidden="true"
    class={[
      'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
      value ? 'translate-x-5' : 'translate-x-0',
    ]}
  ></span>
</button>
