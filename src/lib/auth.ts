import { supabase } from './supabase';

interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  country: string;
  userType: 'particular' | 'profissional';
  knowledgeLevel?: string;
  wineInterests?: string[];
  sweetness?: number;
  body?: number;
  tannins?: number;
  acidity?: number;
  oakPreference?: 'sim' | 'nao' | 'indiferente';
  favoriteWineTypes?: string[];
  preferredRegions?: string[];
  preferredGrapes?: string[];
  acceptMarketing: boolean;
}

export async function registerUser(data: RegisterData) {
  try {
    // 1. Criar usuário no Supabase Auth SEM redirect (evita erro de CORS)
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          first_name: data.firstName,
          last_name: data.lastName,
        }
      }
    });

    if (authError) {
      // Tratamento específico para erro de rede
      if (authError.message.includes('Failed to fetch') || authError.name === 'AuthRetryableFetchError') {
        throw new Error('Erro de conexão. Verifique:\n1. Confirmação de email está DESATIVADA no Supabase\n2. Site URL configurada no Supabase\n3. Sua conexão com internet');
      }
      throw authError;
    }
    
    if (!authData.user) throw new Error('Erro ao criar usuário');

    // 2. Criar perfil do usuário
    const { error: profileError } = await supabase
      .from('user_profiles')
      .insert({
        id: authData.user.id,
        email: data.email,
        first_name: data.firstName,
        last_name: data.lastName,
        name: `${data.firstName} ${data.lastName}`,
        birth_date: data.birthDate,
        country: data.country,
        user_type: data.userType,
        accept_marketing: data.acceptMarketing,
      });

    if (profileError) throw profileError;

    // 3. Criar preferências detalhadas de vinho (se fornecidas)
    if (data.knowledgeLevel || data.wineInterests?.length) {
      const { error: tasteError } = await supabase
        .from('wine_taste_preferences')
        .insert({
          user_id: authData.user.id,
          knowledge_level: data.knowledgeLevel || null,
          wine_interests: data.wineInterests || [],
          sweetness: data.sweetness || 50,
          body: data.body || 50,
          tannins: data.tannins || 50,
          acidity: data.acidity || 50,
          oak_preference: data.oakPreference || 'indiferente',
          favorite_wine_types: data.favoriteWineTypes || [],
          preferred_regions: data.preferredRegions || [],
          preferred_grapes: data.preferredGrapes || [],
        });

      if (tasteError) {
        console.error('Erro ao salvar preferências de sabor:', tasteError);
        // Não bloqueia o cadastro se falhar
      }
    }

    return { success: true, user: authData.user };
  } catch (error: any) {
    console.error('Erro no registro:', error);
    return { 
      success: false, 
      error: error.message || 'Erro ao criar conta' 
    };
  }
}

export async function loginUser(email: string, password: string) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      // Tratamento específico para erro de rede
      if (error.message.includes('Failed to fetch') || error.name === 'AuthRetryableFetchError') {
        throw new Error('Erro de conexão com o servidor. Verifique sua conexão com a internet.');
      }
      throw error;
    }

    // Buscar perfil do usuário
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (profileError) throw profileError;

    return { 
      success: true, 
      user: data.user,
      profile 
    };
  } catch (error: any) {
    console.error('Erro no login:', error);
    return { 
      success: false, 
      error: error.message || 'Erro ao fazer login' 
    };
  }
}

export async function logoutUser() {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('Erro no logout:', error);
    return { 
      success: false, 
      error: error.message || 'Erro ao fazer logout' 
    };
  }
}

export async function getCurrentUser() {
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    
    if (error) throw error;
    if (!user) return { success: false, user: null };

    // Buscar perfil completo
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileError) throw profileError;

    return { 
      success: true, 
      user,
      profile 
    };
  } catch (error: any) {
    console.error('Erro ao buscar usuário:', error);
    return { 
      success: false, 
      user: null,
      error: error.message 
    };
  }
}

export async function getUserPreferences(userId: string) {
  try {
    // Buscar preferências de sabor
    const { data: tastePrefs, error: tasteError } = await supabase
      .from('wine_taste_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (tasteError && tasteError.code !== 'PGRST116') {
      // PGRST116 = não encontrado (ok se não tiver preferências ainda)
      throw tasteError;
    }

    return {
      success: true,
      preferences: tastePrefs || null,
    };
  } catch (error: any) {
    console.error('Erro ao buscar preferências:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}
