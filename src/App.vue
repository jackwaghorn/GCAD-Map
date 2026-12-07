<script setup>
import Globe from './components/Globe.vue'

defineProps({ dataUrl: String })
</script>

<template>
  <div>

  <Globe :data-url="dataUrl" />
  </div>
</template>
