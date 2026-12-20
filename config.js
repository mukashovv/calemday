export const config = {
  supabaseUrl: 'https://tdvlozjvrporsjuolqkf.supabase.co',
  supabasePublishableKey: 'sb_publishable_Y7naoL1Lg_pgiYe_3tIfng_cVnjFs3x',
  // Events are stored in the calemday schema. Run supabase/migrations first (see README).
  cloudEnabled: true,
  // MCP server for AI apps (supabase/functions/calemday-mcp). Set to '' to hide the card in My account.
  mcpUrl: 'https://tdvlozjvrporsjuolqkf.supabase.co/functions/v1/calemday-mcp',
  superTableUrl: 'https://supertable.day/',
};
