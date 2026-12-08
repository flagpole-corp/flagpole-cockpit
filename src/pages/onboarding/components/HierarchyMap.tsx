import { Box, Stack, Typography } from '@mui/material'

export interface HierarchyNode {
  kind: string
  value: string
  filled: boolean
  mono?: boolean
  depth: number
}

/** "Where things live": org › project › environments / flag / key, filled in as the user creates each one. */
export const HierarchyMap = ({ nodes }: { nodes: HierarchyNode[] }): JSX.Element => (
  <Stack spacing={1.5} component="aside" aria-label="Where things live">
    <Box>
      <Typography variant="subtitle2">Where things live</Typography>
      <Typography variant="caption" color="text.secondary">
        Fills in as you create each piece.
      </Typography>
    </Box>
    {nodes.map((node) => (
      <Box
        key={node.kind}
        sx={{
          ml: node.depth * 1.75,
          px: 1.75,
          py: 1.25,
          borderRadius: 2,
          border: 1,
          borderStyle: node.filled ? 'solid' : 'dashed',
          borderColor: node.filled ? 'primary.main' : 'divider',
          bgcolor: node.filled ? 'action.selected' : 'transparent',
          transition: 'all .2s',
        }}
      >
        <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.4, display: 'block' }}>
          {node.kind}
        </Typography>
        <Typography
          variant="body2"
          fontWeight={600}
          color={node.filled ? 'text.primary' : 'text.secondary'}
          sx={{ fontFamily: node.mono && node.filled ? 'monospace' : undefined, overflowWrap: 'anywhere' }}
        >
          {node.value}
        </Typography>
      </Box>
    ))}
  </Stack>
)
