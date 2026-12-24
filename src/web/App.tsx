import { Container, MantineProvider, Text, Title } from '@mantine/core'

export function App() {
  return (
    <MantineProvider defaultColorScheme="auto">
      <Container size="sm" py="xl">
        <Title order={1}>taler</Title>
        <Text c="dimmed">Nothing here yet.</Text>
      </Container>
    </MantineProvider>
  )
}
