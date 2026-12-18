/** One offline catalog per game edition. English defines the required label IDs. */
export type Catalog = Readonly<Record<string,string>>;
export type Tokens = Record<string,string|number>;

export function chooseLocale(available:string[], preferred:readonly string[], fallback='en') {
  for(const tag of preferred){
    const name=tag.replaceAll('_','-').toLowerCase();
    const match=available.find(id=>id.toLowerCase()===name)
      ?? available.find(id=>id.split('-')[0].toLowerCase()===name.split('-')[0]);
    if(match)return match;
  }
  return fallback;
}

export function createLabels<T extends Catalog>(source:T, translations:Record<string,Catalog>, preferred:readonly string[]){
  const languages={en:source,...translations} as Record<string,Catalog>;
  const locale=chooseLocale(Object.keys(languages),preferred);
  const number=new Intl.NumberFormat(locale);
  const plural=new Intl.PluralRules(locale);
  function label(key:keyof T & string, values:Tokens={}){
    const template=languages[locale][key] || source[key] || key;
    return template.replace(/\{(\w+)\}/g,(token,name:string)=>{
      if(!Object.hasOwn(values,name))return token;
      const value=values[name];
      return typeof value==='number'?number.format(value):value;
    });
  }
  return {locale,label,number,plural,dir:/^(ar|he|fa|ur)(-|$)/i.test(locale)?'rtl':'ltr'};
}
