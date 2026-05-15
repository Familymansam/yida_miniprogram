import { Module } from '@nestjs/common';
import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { ClothesModule } from './clothes/clothes.module';
import { RecommendModule } from './recommend/recommend.module';
import { OotdModule } from './ootd/ootd.module';

@Module({
  imports: [ClothesModule, RecommendModule, OotdModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
